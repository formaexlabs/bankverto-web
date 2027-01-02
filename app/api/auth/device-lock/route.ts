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
    // Prefer server-only table; fail open ONLY on missing row/table, return 503 on unexpected DB errors.
    let activeDeviceToken: string | null;
    try {
      activeDeviceToken = await getActiveDeviceToken(user.id);
    } catch {
      return NextResponse.json(
        { error: "Unable to verify active device session right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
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
