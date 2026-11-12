import type {SupabaseClient} from '@supabase/supabase-js';
/**
 * Two Vercel Queue topics provide separate backlog lanes.
 * Workspace and caller identity are authenticated by the route before this check.
 * Fail closed to the standard queue on RPC / entitlement failure.
 */
export async function processingTopic(
 supabase:SupabaseClient,
 userId:string,
 workspaceId:string,
):Promise<'bankverto-ocr-standalone'|'bankverto-ocr-standalone-priority'>{
 if(!userId||!workspaceId)return 'bankverto-ocr-standalone';
 try{
  const {data,error}=await supabase.rpc('has_plan_feature',{
   p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:'priority_processing',
  });
  if(!error&&data===true)return 'bankverto-ocr-standalone-priority';
 }catch{}
 return 'bankverto-ocr-standalone';
}
