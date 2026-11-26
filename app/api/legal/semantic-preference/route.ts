import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {ACCOUNT_SEMANTIC_NOTICE_VERSION,unifiedSemanticScopeConfigured} from '@/lib/legal-policy';
import {readBoundedRequestBody} from '@/lib/request-body';

const headers={'Cache-Control':'private, no-store'};
const available=()=>unifiedSemanticScopeConfigured(process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION);
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(){
 const s=await createClient();const {data:{user},error:authError}=await s.auth.getUser();
 if(authError||!user)return reply({error:'Sign in required.'},401);
 const {data,error}=await s.from('account_semantic_preferences').select('enabled,notice_version').eq('user_id',user.id).maybeSingle();
 if(error)return reply({error:'Preference could not load.'},503);
 return reply({enabled:data?.enabled===true&&data.notice_version===ACCOUNT_SEMANTIC_NOTICE_VERSION,available:available()});
}
export async function POST(request:Request){
 const s=await createClient();const {data:{user},error:authError}=await s.auth.getUser();
 if(authError||!user)return reply({error:'Sign in required.'},401);
 let body;
 try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedRequestBody(request,1024)))}catch{return reply({error:'Invalid preference request.'},400)}
 if(!body||typeof body.enabled!=='boolean'||body.noticeVersion!==ACCOUNT_SEMANTIC_NOTICE_VERSION)return reply({error:'Review the current privacy preference.'},400);
 if(body.enabled&&!available())return reply({error:'Enhanced AI is currently unavailable.'},409);
 const {data,error}=await s.rpc('set_account_semantic_preference',{p_enabled:body.enabled,p_notice_version:ACCOUNT_SEMANTIC_NOTICE_VERSION});
 if(error||data!==body.enabled)return reply({error:'Preference could not save.'},503);
 return reply({enabled:data,available:available()});
}
