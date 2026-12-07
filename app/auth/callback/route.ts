import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import {activateSingleDeviceSession} from '@/lib/device-lock';
import {NextResponse, type NextRequest} from "next/server";
import {createServerClient} from "@supabase/ssr";
import {AUTH_COOKIE_OPTIONS} from "@/lib/supabase/cookie-options";
import {safeReturnTo} from '@/lib/navigation';

export async function GET(request:NextRequest){
 const url=new URL(request.url);
 const code=url.searchParams.get("code");
 const next=url.searchParams.get("next");
 const destination=next==="/reset-password"?next:safeReturnTo(next);
 const response=NextResponse.redirect(new URL(destination,url.origin));
 response.headers.set('Cache-Control','private, no-store');
 if(!code)return NextResponse.redirect(new URL("/login?error=invalid-link",url.origin));
 const supabase=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookieOptions:AUTH_COOKIE_OPTIONS,cookies:{getAll(){return request.cookies.getAll()},setAll(items){items.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});
 const {data,error}=await supabase.auth.exchangeCodeForSession(code);
 if(error)return NextResponse.redirect(new URL("/login?error=expired-link",url.origin));
 await activateSingleDeviceSession(supabase,response);
 if(data.user?.email_confirmed_at)scheduleTransactionalMail(data.user.id);
 return response;
}
