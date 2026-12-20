import {NextResponse} from "next/server";
import {isRecord,isUUID,ruleCreate} from '@/lib/request-validation';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {literalRuleMatch,conflictingRule} from '@/lib/rule-preview';
import {recordAudit} from "@/lib/audit";
import {createClient} from "@/lib/supabase/server";

async function context(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return {error:NextResponse.json({error:"Unauthorized"},{status:401})};
 const requested=requestedCAWorkspace(request);
 const {data:memberships,error:membershipError}=await s.rpc("get_user_ca_workspaces");
 if(membershipError)return {error:NextResponse.json({error:"Practice access could not load. Retry shortly."},{status:503})};
 const items=(memberships||[]) as {workspace_id:string;role:string}[];
 const workspace=requested?items.find(item=>item.workspace_id===requested):items.find(item=>["owner","admin"].includes(item.role));
 if(!workspace||!["owner","admin"].includes(workspace.role))return {error:NextResponse.json({error:"Practice manager access required",code:"access_denied"},{status:403})};
 const feature=await s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspace.workspace_id,p_feature_key:"custom_rules"});
 if(feature.error)return {error:NextResponse.json({error:"Plan access could not load. Retry shortly."},{status:503})};
 if(feature.data!==true)return {error:NextResponse.json({error:"Custom rules require CA Solo or higher.",code:"plan_required"},{status:403})};
 return {s,user,workspaceId:workspace.workspace_id};
}
type Applied={updated:number;matched:number|null;conflicts:number|null};
/** Exact counts come from the atomic server-side apply function; the integer-only function is a rolling-deploy fallback. */
async function applyRule(c:{s:Awaited<ReturnType<typeof createClient>>;workspaceId:string},ruleId:string,clientId:string|null):Promise<Applied|null>{
 const args={p_workspace_id:c.workspaceId,p_rule_id:ruleId,p_client_id:clientId};
 const exact=await c.s.rpc('apply_ca_rule_to_unreviewed_counts',args);
 if(!exact.error&&exact.data&&typeof exact.data==='object'){
  const d=exact.data as Record<string,unknown>;
  const n=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
  if(n(d.updated)!==null)return {updated:n(d.updated) as number,matched:n(d.matched),conflicts:n(d.conflicts)};
  return null;
 }
 if(!exact.error||!['PGRST202','42883'].includes(String(exact.error.code)))return null;
 const legacy=await c.s.rpc('apply_ca_rule_to_unreviewed',args);
 return legacy.error||typeof legacy.data!=='number'?null:{updated:legacy.data,matched:null,conflicts:null};
}
const PREVIEW_SAMPLE_SIZE=200;
const PREVIEW_LABEL=`Sample preview (${PREVIEW_SAMPLE_SIZE} recent transactions)`;
const columns="id,name,pattern,merchant_name,category_id,enabled,ledger_account,voucher_type_override";
const invalid=()=>NextResponse.json({error:"Provide a name, at least 3 match characters, and a valid merchant, category, ledger or voucher override."},{status:400});

export async function GET(request:Request){
 const c=await context(request);if("error" in c)return c.error;
 const {data,error}=await c.s.from("ca_rules").select(columns).eq("workspace_id",c.workspaceId).order("created_at",{ascending:false});
 if(error)return NextResponse.json({error:"Could not load rules."},{status:500});
 return NextResponse.json({rules:data||[]});
}

export async function POST(request:Request){
 const c=await context(request);if("error" in c)return c.error;
 const payload:unknown=await request.json().catch(()=>null);
 if(isRecord(payload)&&payload.action==='apply'){
  const clientId=new URL(request.url).searchParams.get('clientId');
  if(!isUUID(payload.id)||(clientId&&!isUUID(clientId)))return invalid();
  const applied=await applyRule(c,payload.id,clientId||null);
  if(!applied)return NextResponse.json({error:'Could not apply this rule. Check access and unlocked review rows.'},{status:409});
  return NextResponse.json(applied);
 }
 const b=ruleCreate(payload);if(!b)return invalid();
 if(!isRecord(payload)||payload.action!==undefined&&payload.action!=="preview")return invalid();
 if(payload.id!==undefined&&(!isUUID(payload.id)||payload.action!=="preview"))return invalid();
 if(payload.id!==undefined){const {data,error}=await c.s.from("ca_rules").select("id").eq("id",payload.id).eq("workspace_id",c.workspaceId).maybeSingle();if(error)return NextResponse.json({error:"Rule access could not load."},{status:503});if(!data)return NextResponse.json({error:"Rule not found."},{status:404});}
 if(b.categoryId){
  const {data,error}=await c.s.from("categories").select("id").eq("id",b.categoryId).or(`workspace_id.is.null,workspace_id.eq.${c.workspaceId}`).maybeSingle();
  if(error)return NextResponse.json({error:"Category access could not load."},{status:503});
  if(!data)return NextResponse.json({error:"Category is unavailable in this workspace."},{status:400});
 }
 if(payload.action==="preview"){
  const [transactions,rules]=await Promise.all([
   c.s.from("transactions").select("id,transaction_date,merchant_raw,merchant_name,category_id").eq("workspace_id",c.workspaceId).order("transaction_date",{ascending:false}).order("id").limit(PREVIEW_SAMPLE_SIZE),
   c.s.from("ca_rules").select(columns).eq("workspace_id",c.workspaceId).eq("enabled",true).limit(500),
  ]);
  if(transactions.error||rules.error)return NextResponse.json({error:"Could not preview this rule. Retry shortly."},{status:503});
  const draft={id:typeof payload.id==='string'?payload.id:undefined,pattern:b.pattern,merchant_name:b.merchantName,category_id:b.categoryId,ledger_account:b.ledgerAccount??null,voucher_type_override:b.voucherTypeOverride??null,enabled:true};
  const matches=(transactions.data||[]).filter(row=>literalRuleMatch(String(row.merchant_raw||''),b.pattern));
  return NextResponse.json({preview:{label:PREVIEW_LABEL,sampled:true,sampleSize:PREVIEW_SAMPLE_SIZE,checked:transactions.data?.length||0,matched:matches.length,conflicts:matches.filter(row=>conflictingRule(String(row.merchant_raw||''),draft,rules.data||[])).length,sample:matches.slice(0,10).map(row=>({id:row.id,date:row.transaction_date,source:String(row.merchant_raw||'').slice(0,1000),merchant:b.merchantName||row.merchant_name,conflict:conflictingRule(String(row.merchant_raw||''),draft,rules.data||[])}))}});
 }
 const {data,error}=await c.s.from("ca_rules").insert({workspace_id:c.workspaceId,name:b.name,pattern:b.pattern,merchant_name:b.merchantName,category_id:b.categoryId,ledger_account:b.ledgerAccount??null,voucher_type_override:b.voucherTypeOverride??null,created_by:c.user.id}).select(columns).single();
 if(error)return NextResponse.json({error:"Could not create rule."},{status:400});
 await recordAudit(c.s,{workspaceId:c.workspaceId,action:"ca_rule_created",entityType:"ca_rule",entityId:data.id,metadata:{category_id:data.category_id,enabled:data.enabled}});
 const requestedClientId=new URL(request.url).searchParams.get('clientId')||(typeof payload.clientId==='string'?payload.clientId:null);
 const clientId=requestedClientId&&isUUID(requestedClientId)?requestedClientId:null;
 const sweep=await applyRule(c,data.id,clientId);
 return NextResponse.json({rule:data,swept:sweep?.updated??0,matched:sweep?.matched??null,conflicts:sweep?.conflicts??null});
}

export async function PATCH(request:Request){
 const c=await context(request);if("error" in c)return c.error;
 const payload:unknown=await request.json().catch(()=>null);
 if(!isRecord(payload)||!isUUID(payload.id))return NextResponse.json({error:"Invalid rule update."},{status:400});
 let patch:{enabled:boolean}|{name:string;pattern:string;merchant_name:string|null;category_id:string|null;ledger_account?:string|null;voucher_type_override?:string|null};
 if(Object.keys(payload).every(key=>['id','enabled'].includes(key))&&typeof payload.enabled==='boolean')patch={enabled:payload.enabled};
 else{
  const b=ruleCreate(payload);if(!b||Object.keys(payload).some(key=>!['id','name','pattern','merchantName','categoryId','ledgerAccount','voucherTypeOverride','clientId'].includes(key)))return invalid();
  if(b.categoryId){
   const {data,error}=await c.s.from("categories").select("id").eq("id",b.categoryId).or(`workspace_id.is.null,workspace_id.eq.${c.workspaceId}`).maybeSingle();
   if(error)return NextResponse.json({error:"Category access could not load."},{status:503});
   if(!data)return NextResponse.json({error:"Category is unavailable in this practice."},{status:400});
  }
  patch={name:b.name,pattern:b.pattern,merchant_name:b.merchantName,category_id:b.categoryId,...(b.ledgerAccount!==undefined?{ledger_account:b.ledgerAccount}:{}),...(b.voucherTypeOverride!==undefined?{voucher_type_override:b.voucherTypeOverride}:{})};
 }
 const {data,error}=await c.s.from("ca_rules").update(patch).eq("id",payload.id).eq("workspace_id",c.workspaceId).select(columns).maybeSingle();
 if(error)return NextResponse.json({error:"Could not update rule."},{status:400});
 if(!data)return NextResponse.json({error:"Rule not found."},{status:404});
 await recordAudit(c.s,{workspaceId:c.workspaceId,action:('enabled' in patch?"ca_rule_toggled":"ca_rule_updated"),entityType:"ca_rule",entityId:data.id,metadata:{fields:Object.keys(patch)}});
 const requestedClientId=new URL(request.url).searchParams.get('clientId')||(typeof payload.clientId==='string'?payload.clientId:null);
 const clientId=requestedClientId&&isUUID(requestedClientId)?requestedClientId:null;
 const sweep=data.enabled?await applyRule(c,data.id,clientId):null;
 return NextResponse.json({rule:data,swept:sweep?.updated??0,matched:sweep?.matched??null,conflicts:sweep?.conflicts??null});
}

export async function DELETE(request:Request){
 const c=await context(request);if("error" in c)return c.error;
 const id=new URL(request.url).searchParams.get('id');
 if(!isUUID(id))return NextResponse.json({error:"Invalid rule reference."},{status:400});
 const {data,error}=await c.s.from("ca_rules").delete().eq("id",id).eq("workspace_id",c.workspaceId).select("id").maybeSingle();
 if(error)return NextResponse.json({error:"Could not delete rule."},{status:503});
 if(!data)return NextResponse.json({error:"Rule not found."},{status:404});
 await recordAudit(c.s,{workspaceId:c.workspaceId,action:"ca_rule_deleted",entityType:"ca_rule",entityId:id});
 return NextResponse.json({ok:true});
}
