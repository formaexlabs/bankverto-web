import { NextResponse } from "next/server";

function retired() {
  return NextResponse.json({ error: "This endpoint has been retired." }, { status: 410 });
}

export const GET = retired;
export const POST = retired;
export const PATCH = retired;
export const DELETE = retired;
