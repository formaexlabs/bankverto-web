import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import {NextResponse, type NextRequest} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import {AUTH_COOKIE_OPTIONS} from '@/lib/supabase/cookie-options';
import {safeReturnTo} from '@/lib/navigation';

/** Token-hash email links also work when opened on a different browser/device.
 * The existing callback remains the PKCE path for links requested on this device.
 */
export async function GET(request:NextRequest){
 const url=new URL(request.url);
 const hash=url.searchParams.get('token_hash');
 const type=url.searchParams.get('type');
 const destination=type==='recovery'?'/reset-password':safeReturnTo(url.searchParams.get('next'));
 const response=NextResponse.redirect(new URL(destination,url.origin));
 response.headers.set('Cache-Control','private, no-store');
 response.headers.set('Referrer-Policy','no-referrer');
 response.headers.set('X-Robots-Tag','noindex, nofollow');
 const failure=(reason:string)=>{
  const target=NextResponse.redirect(new URL('/login?error='+reason,url.origin));
  target.headers.set('Cache-Control','private, no-store');
  target.headers.set('Referrer-Policy','no-referrer');
  target.headers.set('X-Robots-Tag','noindex, nofollow');
  return target;
 };
 if(!hash||!/^[A-Za-z0-9_-]{1,1024}$/.test(hash)||!['email','signup','recovery','email_change'].includes(type||''))return failure('invalid-link');
 const supabase=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
  cookieOptions:AUTH_COOKIE_OPTIONS,
  cookies:{getAll(){return request.cookies.getAll()},setAll(items){items.forEach(({name,value,options})=>response.cookies.set(name,value,options))}},
 });
 try{
  // Supabase remains the authority for one-time use, expiry and email ownership.
  const {data,error}=await supabase.auth.verifyOtp({token_hash:hash,type:type as 'email'|'signup'|'recovery'|'email_change'});
  if(!error&&data?.user?.email_confirmed_at)scheduleTransactionalMail(data.user.id);
  return error?failure('expired-link'):response;
 }catch{return failure('verification-unavailable')}
}
