/**
 * Two Vercel Queue topics provide separate backlog lanes.
 * Workspace and caller identity are authenticated by the route before this check.
 * Fail closed to the standard queue on RPC / entitlement failure.
 */
export async function processingTopic(
 supabase:{rpc:(name:string,params:Record<string,string>)=>Promise<{data:unknown;error:unknown}>},
 userId:string,
 workspaceId:string,
):Promise<'bankverto-processing'|'bankverto-processing-priority'>{
 if(!userId||!workspaceId)return 'bankverto-processing';
 try{
  const {data,error}=await supabase.rpc('has_plan_feature',{
   p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:'priority_processing',
  });
  if(!error&&data===true)return 'bankverto-processing-priority';
 }catch{}
 return 'bankverto-processing';
}
