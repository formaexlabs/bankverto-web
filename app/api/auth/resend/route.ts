import {NextResponse} from 'next/server';
import {DISPOSABLE_EMAIL_ERROR,isDisposableEmail} from '@/lib/disposable-email';
import {createClient} from '@/lib/supabase/server';
import {readAuthRequestBody,RequestBodyTooLarge} from '@/lib/request-body';
import {isRecord} from '@/lib/request-validation';

export async function POST(request:Request){
 let body: unknown;
 try{
  body=await readAuthRequestBody(request);
 }catch(error){
  if(!(error instanceof RequestBodyTooLarge))throw error;
  return NextResponse.json({error:'Request body is too large.'},{status:413});
 }
 const email=isRecord(body)&&typeof body.email==='string'?body.email.trim():'';
 if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json({error:'Enter a valid email address.'},{status:400});
 if(isDisposableEmail(email))return NextResponse.json({error:DISPOSABLE_EMAIL_ERROR},{status:400});
 try{
  const s=await createClient();
  const appOrigin=process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://')?process.env.NEXT_PUBLIC_APP_URL:'https://bankverto.com';
  const {error}=await s.auth.resend({type:'signup',email,options:{emailRedirectTo:new URL('/auth/confirm?next=/workspaces',appOrigin).toString()}});
  if(error?.status===429)return NextResponse.json({error:'Too many attempts. Wait a minute before requesting another email.',retryAfter:60},{status:429,headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  // Do not reveal whether an address exists or has already been confirmed.
  if(error&&(error.status||0)>=500)return NextResponse.json({error:'Verification email is temporarily unavailable. Please try again shortly.'},{status:503});
  return NextResponse.json({message:'If this account needs verification, a new email has been requested. Check your inbox and spam folder.',retryAfter:60},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Could not connect. Please try again.'},{status:503})}
}
