import type {SupabaseClient} from '@supabase/supabase-js';
export type ProcessingTopic='bankverto-ocr-standalone'|'bankverto-ocr-standalone-priority'|'bankverto-native-statements'|'bankverto-native-statements-priority';
/**
 * Server-resolved priority classes. The numeric values are stored on processing_jobs.priority_class
 * and ordered by the database claim scheduler; nothing here is ever read from a request body.
 */
export const PROCESSING_PRIORITY_CLASSES={standard:0,plus_or_practice:10,pro_or_firm:20,admin_or_reserved:30} as const;
export type ProcessingPriorityClass=typeof PROCESSING_PRIORITY_CLASSES[keyof typeof PROCESSING_PRIORITY_CLASSES];
const KNOWN_CLASSES:readonly number[]=Object.values(PROCESSING_PRIORITY_CLASSES);
export function normalizePriorityClass(value:unknown):ProcessingPriorityClass{
 return typeof value==='number'&&KNOWN_CLASSES.includes(value)?value as ProcessingPriorityClass:PROCESSING_PRIORITY_CLASSES.standard;
}
/** Delivery lane for a class: every paid class uses the priority topic, standard uses the standard one. */
export function classUsesPriorityLane(priorityClass:number):boolean{
 return normalizePriorityClass(priorityClass)>=PROCESSING_PRIORITY_CLASSES.plus_or_practice;
}
export function statementTopic(native:boolean,priority:boolean):ProcessingTopic {
 return native?(priority?'bankverto-native-statements-priority':'bankverto-native-statements'):(priority?'bankverto-ocr-standalone-priority':'bankverto-ocr-standalone');
}
/**
 * Resolves and records the job's priority class on the server. The database function derives the
 * class from the caller's workspace membership and plan entitlements (priority_processing,
 * higher_processing_priority) and takes no class argument. When it is not available yet
 * (migration not applied) or fails, falls back to the legacy single-feature check.
 * Fails closed to the standard class.
 */
export async function resolveProcessingPriorityClass(
 supabase:SupabaseClient,
 userId:string,
 workspaceId:string,
 jobId?:string,
):Promise<ProcessingPriorityClass>{
 if(!userId||!workspaceId)return PROCESSING_PRIORITY_CLASSES.standard;
 if(jobId){
  try{
   const {data,error}=await supabase.rpc('set_processing_job_priority_class',{p_job_id:jobId});
   if(!error&&typeof data==='number'&&KNOWN_CLASSES.includes(data))return data as ProcessingPriorityClass;
  }catch{}
 }
 try{
  const {data,error}=await supabase.rpc('has_plan_feature',{
   p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:'priority_processing',
  });
  if(!error&&data===true)return PROCESSING_PRIORITY_CLASSES.plus_or_practice;
 }catch{}
 return PROCESSING_PRIORITY_CLASSES.standard;
}
/**
 * Two Vercel Queue topics provide separate backlog lanes; the class decides the lane and the
 * database scheduler decides the order inside it.
 * Workspace and caller identity are authenticated by the route before this check.
 */
export async function processingTopic(
 supabase:SupabaseClient,
 userId:string,
 workspaceId:string,
 native=false,
 jobId?:string,
):Promise<ProcessingTopic>{
 const priorityClass=await resolveProcessingPriorityClass(supabase,userId,workspaceId,jobId);
 return statementTopic(native,classUsesPriorityLane(priorityClass));
}
