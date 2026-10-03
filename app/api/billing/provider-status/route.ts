import {NextResponse} from "next/server";
import {razorpayProviderProbe} from "@/lib/razorpay";

export const dynamic="force-dynamic";

export async function GET(){
  return NextResponse.json(await razorpayProviderProbe(),{
    headers:{"Cache-Control":"no-store, max-age=0"},
  });
}
