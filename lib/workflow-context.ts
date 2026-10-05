import {NextResponse} from 'next/server';
import {createClient} from './supabase/server';
import {requestedCAWorkspace} from './ca-workspace-request';

export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function workflowContext(request:Request,manager=false){
  const s=await createClient();const {data:{user}}=await s.auth.getUser();
  if(!user)return {error:NextResponse.json({error:'Sign in to continue.'},{status:401})} as const;
  const params=new URL(request.url).searchParams;
  const ca=params.get('workspace')==='ca'||params.has('workspaceId');
  if(ca){
    const requested=requestedCAWorkspace(request);
    if(!requested||!UUID.test(requested))return {error:NextResponse.json({error:'Choose a practice workspace.'},{status:400})} as const;
    const {data,error}=await s.rpc('get_user_ca_workspaces');
    const member=(data as {workspace_id:string;role:string;client_id:string|null}[]|null)?.find(w=>w.workspace_id===requested);
    if(error)return {error:NextResponse.json({error:'Could not check practice access.'},{status:503})} as const;
    if(!member||manager&&!['owner','admin'].includes(member.role))return {error:NextResponse.json({error:'Practice administrator access is required.'},{status:403})} as const;
    const clientId=params.get('clientId')||null;
    if(clientId&&!UUID.test(clientId)||!['owner','admin'].includes(member.role)&&clientId&&clientId!==member.client_id)return {error:NextResponse.json({error:'Client access unavailable.'},{status:403})} as const;
    return {s,user,workspaceId:requested,ca:true,clientId:['owner','admin'].includes(member.role)?clientId:member.client_id,manager:['owner','admin'].includes(member.role)} as const;
  }
  const {data,error}=await s.rpc('ensure_personal_workspace');
  if(error||!data)return {error:NextResponse.json({error:'Personal workspace unavailable.'},{status:503})} as const;
  return {s,user,workspaceId:String(data),ca:false,clientId:null,manager:true} as const;
}
