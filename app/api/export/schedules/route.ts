import {createClient} from '@/lib/supabase/server';
import {NextResponse} from 'next/server';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const frequencies=new Set(['daily','weekly','monthly']);
const formats=new Set(['csv','xlsx','json']);
const NO_CACHE={'Cache-Control':'private, no-store, max-age=0'};

async function context(request:Request){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return null;
 const hint=new URL(request.url).searchParams.get('workspaceId');
 let workspaceId:string;
 if(hint){
  if(!UUID.test(hint))return null;
  const {data:membership,error}=await s.rpc('get_user_ca_workspaces');
  if(error||!Array.isArray(membership)||!membership.some(x=>x.workspace_id===hint&&['admin','owner'].includes(x.role)))return null;
  const {data:manager}=await s.rpc('is_ca_workspace_manager',{p_workspace_id:hint});
  if(manager!==true)return null;
  workspaceId=hint;
 }else{
  const {data,error}=await s.rpc('ensure_personal_workspace');
  if(error||!data)return null;
  workspaceId=data as string;
 }
 return {s,user,workspaceId,requiredPlan:hint?'CA Firm':'Personal Pro'};
}

export async function GET(request:Request){
 const c=await context(request);
 if(!c)return NextResponse.json({error:'Workspace export access required.'},{status:403,headers:NO_CACHE});
 const {data:allowed,error:featureError}=await c.s.rpc('has_plan_feature',{p_user_id:c.user.id,p_workspace_id:c.workspaceId,p_feature_key:'scheduled_exports'});
 if(featureError)return NextResponse.json({error:'Scheduled export access could not be checked.'},{status:503,headers:NO_CACHE});
 const {data,error}=await c.s.from('export_schedules').select('id,frequency,format,client_id,enabled,next_run_at,last_export_id,pending_export_id,last_error_code').eq('workspace_id',c.workspaceId).maybeSingle();
 if(error)return NextResponse.json({error:'Scheduled export settings unavailable.'},{status:503,headers:NO_CACHE});
 return NextResponse.json({schedule:data||null,allowed:allowed===true,requiredPlan:c.requiredPlan,configured:Boolean(process.env.CRON_SECRET&&process.env.CRON_SECRET.length>=16)},{headers:NO_CACHE});
}

export async function POST(request:Request){
 const c=await context(request);
 if(!c)return NextResponse.json({error:'Workspace export access required.'},{status:403,headers:NO_CACHE});
 const {data:allowed,error:featureError}=await c.s.rpc('has_plan_feature',{p_user_id:c.user.id,p_workspace_id:c.workspaceId,p_feature_key:'scheduled_exports'});
 if(featureError)return NextResponse.json({error:'Scheduled export access could not be checked.'},{status:503,headers:NO_CACHE});
 if(allowed!==true)return NextResponse.json({error:'Scheduled exports are included in '+c.requiredPlan+'.'},{status:403,headers:NO_CACHE});
 if(!process.env.CRON_SECRET||process.env.CRON_SECRET.length<16)return NextResponse.json({error:'Daily scheduling is not configured on this deployment.'},{status:503,headers:NO_CACHE});
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid scheduled export settings.'},{status:400,headers:NO_CACHE});
 const frequency=body.frequency,format=body.format;
 const clientId=body.clientId==null||body.clientId===''?null:body.clientId;
 if(typeof frequency!=='string'||!frequencies.has(frequency)||
    typeof format!=='string'||!formats.has(format)||
    (clientId!==null&&(typeof clientId!=='string'||!UUID.test(clientId))))return NextResponse.json({error:'Choose a valid frequency, file format and client.'},{status:400,headers:NO_CACHE});
 const {data,error}=await c.s.rpc('save_export_schedule',{
  p_workspace:c.workspaceId,p_frequency:frequency,p_format:format,p_client:clientId,
 });
 if(error){
  const reason=error.message||'';
  const status=reason.includes('dispatch_pending')?409:reason.includes('feature_unavailable')?403:400;
  return NextResponse.json({error:status===409?'A queued export must dispatch before changing this schedule.':
   status===403?'This plan or workspace cannot use the selected export format.':
   'Scheduled export could not be saved.'},{status,headers:NO_CACHE});
 }
 return NextResponse.json({scheduleId:data},{status:201,headers:NO_CACHE});
}

export async function DELETE(request:Request){
 const c=await context(request);
 if(!c)return NextResponse.json({error:'Workspace export access required.'},{status:403,headers:NO_CACHE});
 const {error}=await c.s.rpc('disable_export_schedule',{p_workspace:c.workspaceId});
 if(error)return NextResponse.json({error:'Could not disable this schedule.'},{status:403,headers:NO_CACHE});
 return NextResponse.json({disabled:true},{headers:NO_CACHE});
}
