import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function GET(request:Request){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Authentication required'},{status:401});
 const {data:members,error:membershipError}=await s.rpc('get_user_ca_workspaces');
 if(membershipError)return NextResponse.json({error:'Could not resolve CA workspace'},{status:503});
 const requested=requestedCAWorkspace(request);
 const workspace=requested?(members||[]).find((w:any)=>w.workspace_id===requested):(members||[]).find((w:any)=>w.role==='owner'||w.role==='admin');
 if(!workspace||!['owner','admin'].includes(workspace.role))return NextResponse.json({error:'CA Workspace manager access required',code:"access_denied"},{status:403});
 const access=await s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:workspace.workspace_id,p_feature_key:'audit_trail'});
 if(access.error)return NextResponse.json({error:'Plan access could not load. Retry shortly.'},{status:503});
 if(access.data!==true)return NextResponse.json({error:'Audit history requires CA Solo or higher.',code:"plan_required"},{status:403});

 const params=new URL(request.url).searchParams;
 const cursor=params.get('beforeId');
 if(cursor&&!/^\d{1,20}$/.test(cursor))return NextResponse.json({error:'Invalid audit cursor'},{status:400});
 const rawLimit=Number.parseInt(params.get('limit')||'100',10);
 const limit=Number.isFinite(rawLimit)?Math.min(200,Math.max(20,rawLimit)):100;
 let query=s.from('audit_logs').select('id,actor_id,action,entity_type,entity_id,metadata,created_at')
  .eq('workspace_id',workspace.workspace_id).order('id',{ascending:false}).limit(limit);
 if(cursor)query=query.lt('id',cursor);
 const [eventsResult,teamResult]=await Promise.all([
  query,
  s.rpc('get_ca_team_directory',{p_workspace_id:workspace.workspace_id}),
 ]);
 if(eventsResult.error)return NextResponse.json({error:'Could not load audit history'},{status:503});
 const identities=new Map((teamResult.data||[]).map((member:any)=>[member.user_id,member.email||member.user_id]));
 const events=(eventsResult.data||[]).map((event:any)=>({...event,actor:identities.get(event.actor_id)||event.actor_id||'System'}));
 const last=events.at(-1);
 return NextResponse.json({workspace:{id:workspace.workspace_id,name:workspace.workspace_name},events,nextBeforeId:events.length===limit&&last?String(last.id):null});
}

