import type {SupabaseClient} from '@supabase/supabase-js';
export type ProcessingTopic='bankverto-ocr-standalone'|'bankverto-ocr-standalone-priority'|'bankverto-native-statements'|'bankverto-native-statements-priority';
export function statementTopic(native:boolean,priority:boolean):ProcessingTopic {
 return native?(priority?'bankverto-native-statements-priority':'bankverto-native-statements'):(priority?'bankverto-ocr-standalone-priority':'bankverto-ocr-standalone');
}
/**
 * Two Vercel Queue topics provide separate backlog lanes.
 * Workspace and caller identity are authenticated by the route before this check.
 * Fail closed to the standard queue on RPC / entitlement failure.
 */
export async function processingTopic(
 supabase:SupabaseClient,
 userId:string,
 workspaceId:string,
 native=false,
):Promise<ProcessingTopic>{
 if(!userId||!workspaceId)return statementTopic(native,false);
 try{
  const {data,error}=await supabase.rpc('has_plan_feature',{
   p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:'priority_processing',
  });
  if(!error&&data===true)return statementTopic(native,true);
 }catch{}
 return statementTopic(native,false);
}
