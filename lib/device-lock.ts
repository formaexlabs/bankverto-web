import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import { createServiceAdmin } from "@/lib/supabase/service-admin";

export const DEVICE_LOCK_COOKIE = "bankverto_device_token";
const DEVICE_LOCK_MAX_AGE = 30 * 24 * 60 * 60;
const MISSING_TABLE_OR_ROW_CODES = new Set(["PGRST116", "42P01", "PGRST205"]);

/**
 * Reads the active device token from the server-only `user_device_sessions` table.
 * Fails open (`null`) ONLY when no row exists yet or the table has not been migrated
 * (`PGRST116` / `42P01` / `PGRST205`) so existing signed-in sessions are not locked out on rollout.
 * Throws on unexpected database/network errors so callers can fail closed with 503.
 */
export async function getActiveDeviceToken(userId: string): Promise<string | null> {
  const admin = createServiceAdmin(AbortSignal.timeout(5000));
  const { data, error } = await admin
    .from("user_device_sessions")
    .select("active_device_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (error.code && MISSING_TABLE_OR_ROW_CODES.has(error.code)) return null;
    throw error;
  }
  if (!data || typeof data.active_device_token !== "string") return null;
  return data.active_device_token;
}

/**
 * Persists a fresh active device token in the server-only `user_device_sessions` table.
 * Returns true if persisted via service role, false otherwise.
 */
async function saveActiveDeviceToken(userId: string, token: string): Promise<boolean> {
  try {
    const admin = createServiceAdmin(AbortSignal.timeout(5000));
    const { error } = await admin.from("user_device_sessions").upsert(
      { user_id: userId, active_device_token: token, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Enforces 1 active device per account by revoking all other sessions in Supabase
 * and binding a fresh per-device token in the server-only `user_device_sessions` table
 * plus an HttpOnly cookie.
 *
 * Temporary transition compatibility: also dual-writes `user_metadata.active_device_token`
 * until a follow-up PR migrates `proxy.ts` to read `user_device_sessions`, preventing
 * stale `user_metadata` tokens from kicking newly authenticated devices.
 */
export async function activateSingleDeviceSession(
  supabase: SupabaseClient,
  response: NextResponse,
  userId?: string,
): Promise<string> {
  const token = crypto.randomUUID();
  let resolvedUserId = userId;
  if (!resolvedUserId) {
    const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    resolvedUserId = data.user?.id;
  }
  await Promise.allSettled([
    supabase.auth.signOut({ scope: "others" }),
    resolvedUserId ? saveActiveDeviceToken(resolvedUserId, token) : Promise.resolve(false),
    // Temporary dual-write so untouched `proxy.ts` stays in sync with the new cookie token.
    supabase.auth.updateUser({ data: { active_device_token: token } }),
  ]);
  response.cookies.set(DEVICE_LOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_LOCK_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  return token;
}

export function clearSingleDeviceCookie(response: NextResponse) {
  response.cookies.set(DEVICE_LOCK_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
}
