import {NextResponse} from 'next/server';
import {recordAudit} from '@/lib/audit';
import {createClient} from '@/lib/supabase/server';
import {isolateCounterpartyAndLabel} from '@/lib/universal-narration-parser';
import {sanitizeTransactionPatch} from '@/lib/processing/transaction-schema-guard';

export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});

 const {id}=await params;
 const body=await req.json().catch(()=>null);
 if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid payload'},{status:400});

 const allowed=new Set(['merchant_name','description','manual_description','category_id','review_required','ca_flagged_for_query']);
 const patch:Record<string,unknown>={};
 for(const [key,value] of Object.entries(body))if(allowed.has(key))patch[key]=value;
 if(!Object.keys(patch).length)return NextResponse.json({error:'Nothing to update'},{status:400});

 if('manual_description' in patch&&patch.manual_description!==null){
  if(typeof patch.manual_description!=='string'||!patch.manual_description.trim()||patch.manual_description.trim().length>2000)return NextResponse.json({error:'Description must be 1–2,000 characters.'},{status:400});
  patch.manual_description=patch.manual_description.trim();
 }
 if('ca_flagged_for_query' in patch&&typeof patch.ca_flagged_for_query!=='boolean'){
  return NextResponse.json({error:'Invalid review flag.'},{status:400});
 }

 const {data:before}=await supabase.from('transactions')
  .select('id,workspace_id,merchant_raw,merchant_name,category_id')
  .eq('id',id)
  .maybeSingle();
 if(!before)return NextResponse.json({error:'Transaction not found'},{status:404});

 const safePatch=sanitizeTransactionPatch(patch);
 const {data,error}=await supabase.rpc('update_transaction_review',{
  p_transaction_id:id,
  p_patch:safePatch,
 });
 if(error){
  const message=String(error.message||'');
  if(message.includes('review_period_locked'))return NextResponse.json({error:'Reopen the statement or its review period before making corrections.'},{status:409});
  if(message.includes('transaction_not_found')||message.includes('transaction_access_denied'))return NextResponse.json({error:'Transaction not found'},{status:404});
  if(message.includes('invalid_merchant_name'))return NextResponse.json({error:'Counterparty name must be 1–300 characters.'},{status:400});
  if(message.includes('invalid_description'))return NextResponse.json({error:'Description must be 1–2,000 characters.'},{status:400});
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
   const rawSource=String(tx.merchant_raw||before.merchant_raw||tx.merchant_name||before.merchant_name||'').trim();
   const dir=tx.direction==='credit'?'credit':'debit';
   const iso=isolateCounterpartyAndLabel(rawSource,dir);
   const merchantKey=(iso.normalizedKey||iso.counterparty||String(tx.merchant_name||before.merchant_name||rawSource)).trim().toLowerCase();
   const canonicalName=String(tx.merchant_name||before.merchant_name||iso.counterparty||rawSource||'').trim();
   const categoryId=(tx.category_id as string|null)||null;
   if(merchantKey){
    const memory=await supabase.from('merchant_memory').upsert({
     workspace_id:before.workspace_id,
     merchant_key:merchantKey,
     canonical_name:canonicalName,
     category_id:categoryId,
     updated_by:user.id,
    },{onConflict:'workspace_id,merchant_key'});
    if(memory.error)console.error('merchant_memory_update_failed',{transactionId:id,code:memory.error.code});

    if(caWs&&merchantKey.length>=3){
     const existingRule=await supabase
      .from('ca_rules')
      .select('id')
      .eq('workspace_id',before.workspace_id)
      .ilike('pattern',merchantKey)
      .limit(1)
      .maybeSingle();
     if(existingRule.error){
      console.error('ca_rule_lookup_failed',{transactionId:id,workspaceId:before.workspace_id,code:existingRule.error.code});
     }else if(existingRule.data?.id){
      const updatedRule=await supabase
       .from('ca_rules')
       .update({merchant_name:canonicalName||null,category_id:categoryId,enabled:true})
       .eq('id',existingRule.data.id)
       .eq('workspace_id',before.workspace_id);
      if(updatedRule.error){
       console.error('ca_rule_update_failed',{transactionId:id,workspaceId:before.workspace_id,ruleId:existingRule.data.id,code:updatedRule.error.code});
      }
     }else{
      const insertedRule=await supabase.from('ca_rules').insert({
       workspace_id:before.workspace_id,
       name:(canonicalName||merchantKey).slice(0,80),
       pattern:merchantKey.slice(0,120),
       merchant_name:canonicalName||null,
       category_id:categoryId,
       enabled:true,
      });
      if(insertedRule.error){
       console.error('ca_rule_insert_failed',{transactionId:id,workspaceId:before.workspace_id,code:insertedRule.error.code});
      }
     }
    }
   }
  }
 }

 await recordAudit(supabase,{workspaceId:before.workspace_id,action:'transaction_updated',entityType:'transaction',entityId:id,metadata:{fields:Object.keys(patch)}});
 return NextResponse.json({transaction:tx});
}

