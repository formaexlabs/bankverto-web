/** Configuration availability only; this makes no provider request containing customer data. */
export async function processingReadiness(){
 const url=(process.env.PROCESSING_API_URL||'https://bankverto-processing.vercel.app').replace(/\/$/,'');
 try{
  const response=await fetch(`${url}/health`,{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!response.ok)return {ready:false,reason:'processing_unavailable'};
  const data=await response.json();
  const ai=data?.ai_enrichment;
  if(data?.service!=='bankverto-processing'||ai?.provider!=='cloudflare_workers_ai')return {ready:false,reason:'processing_unavailable'};
  return ai?.configured===true?{ready:true,reason:null,
   statementInterpretationVersion:data?.statement_interpretation?.version===1?1:0,
   sourceConfirmationVersion:data?.statement_interpretation?.source_confirmation_version===1?1:0}:{ready:false,reason:'processing_setup_pending'};
 }catch{return {ready:false,reason:'processing_unavailable'}}
}
