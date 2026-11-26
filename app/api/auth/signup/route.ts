import {TERMS_VERSION,PRIVACY_VERSION,validPolicyAcceptance,ACCOUNT_SEMANTIC_NOTICE_VERSION,unifiedSemanticScopeConfigured} from '@/lib/legal-policy';
import {NextResponse} from 'next/server';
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
 if(!isRecord(body) || typeof body.email!=='string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length>254 || typeof body.password!=='string' || body.password.length<8 || body.password.length>128)
   return NextResponse.json({error:'Enter a valid email and a password between 8 and 128 characters.'},{status:400});
 if(!validPolicyAcceptance(body))return NextResponse.json({error:'Accept the current policies and confirm you are at least 18 to create an account.'},{status:400});
 const semanticOptIn=body.semanticOptIn===true;
 if((body.semanticOptIn!==undefined&&typeof body.semanticOptIn!=='boolean')||
    (semanticOptIn&&(body.semanticAccountNoticeVersion!==ACCOUNT_SEMANTIC_NOTICE_VERSION||!unifiedSemanticScopeConfigured(process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION))))
  return NextResponse.json({error:'Review the current optional AI processing preference and try again.'},{status:409});
 try{
  const client=await createClient();
  const {data,error}=await client.auth.signUp({email:body.email.trim(),password:body.password,options:{emailRedirectTo:new URL('/auth/callback?next=/workspaces',process.env.NEXT_PUBLIC_APP_URL||'https://bankverto.com').toString(),data:{terms_accepted:true,terms_version:TERMS_VERSION,privacy_version:PRIVACY_VERSION,adult_confirmed:true,...(semanticOptIn?{semantic_enrichment_opt_in:true,semantic_account_notice_version:ACCOUNT_SEMANTIC_NOTICE_VERSION}:{})}}});
  if(error)return NextResponse.json({error:error.status===429?'Too many attempts. Please try again later.':'Account creation could not be completed. Check your details or try signing in.'},{status:error.status===429?429:400,headers:error.status===429?{'Retry-After':'60'}:undefined});
  return NextResponse.json({signedIn:Boolean(data.session),retryAfter:60,message:'Check your email for the next step. If you already have an account, sign in.'},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Could not connect. Please try again.'},{status:503})}
}
