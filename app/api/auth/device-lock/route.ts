import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { activateSingleDeviceSession, DEVICE_LOCK_COOKIE, getActiveDeviceToken } from "@/lib/device-lock";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let checkConflict = false;
  let force = false;
  try {
    const raw = await request.text();
    if (raw.trim()) {
      const body = JSON.parse(raw) as { checkConflict?: unknown; force?: unknown };
      checkConflict = body?.checkConflict === true;
      force = body?.force === true;
    }
  } catch {
    // Empty or non-JSON body defaults to immediate activation for backward compatibility.
  }

  if (checkConflict && !force) {
    // Prefer server-only table; fall back cleanly to null (no forced logout) when missing on rollout.
    const activeDeviceToken = await getActiveDeviceToken(user.id);
    const cookieDeviceToken = request.cookies.get(DEVICE_LOCK_COOKIE)?.value || null;
    if (activeDeviceToken && cookieDeviceToken !== activeDeviceToken) {
      return NextResponse.json(
        {
          ok: false,
          code: "device_session_active",
          error: "Your account is currently active on another device.",
        },
        { status: 409, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  }

  const response = NextResponse.json(
    { ok: true, transferred: true },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  await activateSingleDeviceSession(supabase, response, user.id);
  return response;
}
