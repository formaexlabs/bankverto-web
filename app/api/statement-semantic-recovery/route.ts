import {after,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {enqueueUnifiedSemantics,unifiedSemanticEnabled} from '@/lib/processing/semantic-job';
import {UUID_RE} from '@/lib/processing/transaction-schema-guard';

const headers={'Cache-Control':'private, no-store'};
const reply=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const uuid=UUID_RE;

export async function POST(request:Request){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return reply('Sign in required.',401);
  if(!unifiedSemanticEnabled())return reply('Optional enrichment is not available.',409);
  const body=await request.json().catch(()=>null);
  if(!body||typeof body.documentId!=='string'||!uuid.test(body.documentId)||typeof body.version!=='string'||body.version.length>48||!Number.isFinite(Date.parse(body.version)))return reply('Refresh the statement before continuing.',400);
  // RLS verifies current document access; the RPC independently checks uploader,
  // workspace/client membership, both notices, locks and the exact paused version.
  const doc=await supabase.from('documents').select('id,uploaded_by').eq('id',body.documentId).maybeSingle();
  if(doc.error||doc.data?.uploaded_by!==user.id)return reply('Statement not found.',404);
  const result=await supabase.rpc('resume_statement_semantic_dispatch',{p_document_id:body.documentId,p_expected_version:body.version});
  if(result.error||result.data!==true)return reply('Enrichment cannot be resumed. Refresh and check consent and review locks.',409);
  // The pending state is durable even if publication fails or the request dies.
  const documentId=body.documentId;
  after(async()=>{try{await enqueueUnifiedSemantics(documentId);}catch{console.warn('semantic_recovery_dispatch_deferred');}});
  return NextResponse.json({ok:true},{headers});
}
