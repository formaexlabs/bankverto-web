import {NextResponse} from 'next/server';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {isRecord,isUUID,ledgerMapping} from '@/lib/request-validation';
import {recordAudit} from '@/lib/audit';
import {createClient} from '@/lib/supabase/server';

async function context(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return {error:NextResponse.json({error:'Unauthorized'},{status:401})};
 const {data,error}=await s.rpc('get_user_ca_workspaces');
 if(error)return {error:NextResponse.json({error:'Practice access could not load. Retry shortly.'},{status:503})};
 const requested=requestedCAWorkspace(request),items=(data||[]) as {workspace_id:string;role:string}[];
 const w=requested?items.find(item=>item.workspace_id===requested):items.find(item=>['owner','admin'].includes(item.role));
 if(!w||!['owner','admin'].includes(w.role))return {error:NextResponse.json({error:'Practice manager access required',code:'access_denied'},{status:403})};
 const access=await s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:w.workspace_id,p_feature_key:'ledger_mapping'});
 if(access.error)return {error:NextResponse.json({error:'Plan access could not load. Retry shortly.'},{status:503})};
 if(access.data!==true)return {error:NextResponse.json({error:'Ledger mapping requires CA Solo or higher.',code:'plan_required'},{status:403})};
 const clientId=new URL(request.url).searchParams.get('clientId');
 if(clientId){
  if(!isUUID(clientId))return {error:NextResponse.json({error:'Choose a valid client.'},{status:400})};
  const selected=await s.from('ca_clients').select('id').eq('workspace_id',w.workspace_id).eq('id',clientId).maybeSingle();
  if(selected.error||!selected.data)return {error:NextResponse.json({error:'Client unavailable.'},{status:404})};
 }
 return {s,user,workspaceId:w.workspace_id,clientId};
}
const columns='id,category_id,ledger_account,tax_code';
const table=(c:{clientId:string|null})=>c.clientId?'ca_client_ledger_mappings':'ca_ledger_mappings';
const invalid=()=>NextResponse.json({error:'Choose a valid category and a ledger account up to 200 characters. Tax codes may contain up to 100 characters.'},{status:400});

export async function GET(request:Request){
 const c=await context(request);if('error' in c)return c.error;
 let q=c.s.from(table(c)).select(columns).eq('workspace_id',c.workspaceId);
 if(c.clientId)q=q.eq('client_id',c.clientId);
 const {data,error}=await q.order('updated_at',{ascending:false}).order('id');
 if(error)return NextResponse.json({error:'Could not load ledger mappings.'},{status:503});
 const profile=c.clientId?await c.s.from('ca_tally_profiles').select('ledgers').eq('workspace_id',c.workspaceId).eq('client_id',c.clientId).maybeSingle():null;
 if(profile?.error)return NextResponse.json({error:'Could not read the client ledger chart.'},{status:503});
 return NextResponse.json({mappings:data||[],ledgers:profile?.data?.ledgers||[]});
}

async function save(request:Request,editing:boolean){
 const c=await context(request);if('error' in c)return c.error;
 const payload:unknown=await request.json().catch(()=>null),b=ledgerMapping(payload);
 if(!b||!isRecord(payload)||Object.keys(payload).some(key=>!['categoryId','ledgerAccount','taxCode',...(editing?['id']:[])].includes(key))||editing&&!isUUID(payload.id))return invalid();
 const category=await c.s.from('categories').select('id').eq('id',b.categoryId).or(`workspace_id.is.null,workspace_id.eq.${c.workspaceId}`).maybeSingle();
 if(category.error)return NextResponse.json({error:'Category access could not load. Retry shortly.'},{status:503});
 if(!category.data)return NextResponse.json({error:'Category is unavailable in this practice.'},{status:400});
 const patch={ledger_account:b.ledgerAccount,tax_code:b.taxCode,updated_at:new Date().toISOString()};
 // Editing stays bound to the row and its category. Creation never silently
 // overwrites another manager's existing mapping for this category.
 const result=editing?await (()=>{
  let update=c.s.from(table(c)).update(patch).eq('id',payload.id).eq('workspace_id',c.workspaceId).eq('category_id',b.categoryId);
  if(c.clientId)update=update.eq('client_id',c.clientId);
  return update.select(columns).maybeSingle();
 })():await c.s.from(table(c)).insert({...patch,workspace_id:c.workspaceId,category_id:b.categoryId,created_by:c.user.id,...(c.clientId?{client_id:c.clientId}:{})}).select(columns).single();
 if(result.error)return NextResponse.json({error:result.error.code==='23505'?'This category already has a mapping. Reload the list and edit it.':'Could not save ledger mapping.'},{status:result.error.code==='23505'?409:503});
 if(!result.data)return NextResponse.json({error:'Mapping not found. Reload the list.'},{status:404});
 await recordAudit(c.s,{workspaceId:c.workspaceId,action:editing?'ledger_mapping_updated':'ledger_mapping_created',entityType:'ca_ledger_mapping',entityId:result.data.id,metadata:{category_id:b.categoryId}});
 return NextResponse.json({mapping:result.data});
}
export async function POST(request:Request){return save(request,false)}
export async function PATCH(request:Request){return save(request,true)}

export async function DELETE(request:Request){
 const c=await context(request);if('error' in c)return c.error;
 const id=new URL(request.url).searchParams.get('id');
 if(!isUUID(id))return NextResponse.json({error:'Invalid mapping reference.'},{status:400});
 let q=c.s.from(table(c)).delete().eq('id',id).eq('workspace_id',c.workspaceId);
 if(c.clientId)q=q.eq('client_id',c.clientId);
 const {data,error}=await q.select('id').maybeSingle();
 if(error)return NextResponse.json({error:'Could not delete ledger mapping. Retry shortly.'},{status:503});
 if(!data)return NextResponse.json({error:'Mapping not found. Reload the list.'},{status:404});
 await recordAudit(c.s,{workspaceId:c.workspaceId,action:'ledger_mapping_deleted',entityType:'ca_ledger_mapping',entityId:id});
 return NextResponse.json({ok:true});
}
