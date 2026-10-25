import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function POST(request:Request){
 const body=await request.json().catch(()=>null);
 const email=typeof body?.email==='string'?body.email.trim():'';
 if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json({error:'Enter a valid email address.'},{status:400});
 try{
  const s=await createClient();
  const {error}=await s.auth.resend({type:'signup',email,options:{emailRedirectTo:new URL('/auth/callback?next=/workspaces',process.env.NEXT_PUBLIC_APP_URL||'https://bankverto.com').toString()}});
  if(error?.status===429)return NextResponse.json({error:'Too many attempts. Wait a minute before requesting another email.',retryAfter:60},{status:429,headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  // Do not reveal whether an address exists or has already been confirmed.
  if(error&&(error.status||0)>=500)return NextResponse.json({error:'Verification email is temporarily unavailable. Please try again shortly.'},{status:503});
  return NextResponse.json({message:'If this account needs verification, a new email has been requested. Check your inbox and spam folder.',retryAfter:60},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Could not connect. Please try again.'},{status:503})}
}
