import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { activateSingleDeviceSession } from "@/lib/device-lock";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  await activateSingleDeviceSession(supabase, response);
  return response;
}
