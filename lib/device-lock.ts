import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";

export const DEVICE_LOCK_COOKIE = "bankverto_device_token";
const DEVICE_LOCK_MAX_AGE = 30 * 24 * 60 * 60;

/**
 * Enforces 1 active device per account by revoking all other sessions in Supabase
 * and binding a fresh per-device token to user_metadata + an HttpOnly cookie.
 */
export async function activateSingleDeviceSession(
  supabase: SupabaseClient,
  response: NextResponse,
): Promise<string> {
  const token = crypto.randomUUID();
  await Promise.allSettled([
    supabase.auth.signOut({ scope: "others" }),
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
