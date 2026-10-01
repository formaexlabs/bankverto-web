import {NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {createClient} from '@/lib/supabase/server';

async function writeAudit(workspaceId:string,userId:string,id:string,fields:string[]){
 try{
  const admin=createAdminClient();
  const {error}=await admin.from('audit_logs').insert({
   workspace_id:workspaceId,
   actor_id:userId,
   action:'transaction_updated',
   entity_type:'transaction',
   entity_id:id,
   metadata:{fields},
  });
  if(error)console.error('transaction_audit_failed',{transactionId:id,code:error.code});
 }catch(error){
  console.error('transaction_audit_unavailable',{
   transactionId:id,
   error:error instanceof Error?error.message:'unknown',
  });
 }
}

export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});

 const {id}=await params;
 const body=await req.json().catch(()=>null);
 if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid payload'},{status:400});

 const allowed=new Set(['merchant_name','description','category_id','review_required']);
 const patch:Record<string,unknown>={};
 for(const [key,value] of Object.entries(body))if(allowed.has(key))patch[key]=value;
 if(!Object.keys(patch).length)return NextResponse.json({error:'Nothing to update'},{status:400});

 const {data:before}=await supabase.from('transactions')
  .select('id,workspace_id,merchant_raw,merchant_name,category_id')
  .eq('id',id)
  .maybeSingle();
 if(!before)return NextResponse.json({error:'Transaction not found'},{status:404});

 const {data,error}=await supabase.rpc('update_transaction_review',{
  p_transaction_id:id,
  p_patch:patch,
 });
 if(error){
  const message=String(error.message||'');
  if(message.includes('transaction_not_found')||message.includes('transaction_access_denied'))return NextResponse.json({error:'Transaction not found'},{status:404});
  if(message.includes('invalid_merchant_name'))return NextResponse.json({error:'Counterparty name must be 1–300 characters.'},{status:400});
  if(message.includes('invalid_description'))return NextResponse.json({error:'Description is too long.'},{status:400});
  if(message.includes('invalid_review_flag'))return NextResponse.json({error:'Invalid review flag.'},{status:400});
  if(message.includes('invalid_category')||message.includes('category_not_available'))return NextResponse.json({error:'Category not available in this workspace.'},{status:400});
  return NextResponse.json({error:'Transaction update rejected'},{status:503});
 }
 const tx=(data&&typeof data==='object'?data:{}) as Record<string,unknown>;

 if(('merchant_name' in patch||'category_id' in patch)){
  const {data:ca}=await supabase.rpc('get_user_ca_workspaces');
  const caWs=(ca||[]).find((w:any)=>w.workspace_id===before.workspace_id);
  const canRemember=!caWs||['owner','admin'].includes(caWs.role);
  if(canRemember){
   const merchantKey=String(tx.merchant_raw||before.merchant_raw||tx.merchant_name||before.merchant_name||'').trim().toLowerCase();
   if(merchantKey){
    const memory=await supabase.from('merchant_memory').upsert({
     workspace_id:before.workspace_id,
     merchant_key:merchantKey,
     canonical_name:String(tx.merchant_name||before.merchant_name||before.merchant_raw||''),
     category_id:(tx.category_id as string|null)||null,
     updated_by:user.id,
    },{onConflict:'workspace_id,merchant_key'});
    if(memory.error)console.error('merchant_memory_update_failed',{transactionId:id,code:memory.error.code});
   }
  }
 }

 void writeAudit(before.workspace_id,user.id,id,Object.keys(patch));
 return NextResponse.json({transaction:tx});
}
