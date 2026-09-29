import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
export async function POST(request:Request){
 const body=await request.json().catch(()=>null);
 if(!body || typeof body.email!=='string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length>254 || typeof body.password!=='string' || body.password.length<12 || body.password.length>128)
   return NextResponse.json({error:'Enter a valid email and a password between 12 and 128 characters.'},{status:400});
 if(body.acceptTerms!==true || body.termsVersion!=='2026-09-27')return NextResponse.json({error:'Accept the current Terms & Conditions to create an account.'},{status:400});
 try{
  const client=await createClient();
  const {data,error}=await client.auth.signUp({email:body.email.trim(),password:body.password,options:{emailRedirectTo:new URL('/auth/callback?next=/workspaces',request.url).toString(),data:{terms_accepted:true,terms_version:'2026-09-27'}}});
  if(error)return NextResponse.json({error:error.status===429?'Too many attempts. Please try again later.':'Account creation could not be completed. Check your details or try signing in.'},{status:error.status===429?429:400});
  return NextResponse.json({signedIn:Boolean(data.session),message:'Check your email for the next step. If you already have an account, sign in.'});
 }catch{return NextResponse.json({error:'Could not connect. Please try again.'},{status:503})}
}
