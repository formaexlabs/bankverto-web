import {NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {createClient} from '@/lib/supabase/server';
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {id}=await params; const body=await req.json().catch(()=>null); if(!body||typeof body!=='object')return NextResponse.json({error:'Invalid payload'},{status:400});
 const {data:tx0}=await supabase.from('transactions').select('id,workspace_id,merchant_raw,merchant_name').eq('id',id).single(); if(!tx0)return NextResponse.json({error:'Transaction not found'},{status:404});
 const {data:ca}=await supabase.rpc('get_user_ca_workspaces'); const caWs=(ca||[]).find((w:any)=>w.workspace_id===tx0.workspace_id);
 if(caWs){
   const manager=caWs.role==='admin'||caWs.role==='owner';
   if(!manager){
     if(!caWs.client_id)return NextResponse.json({error:'Transaction not found'},{status:404});
     const {data:linked}=await supabase.from('client_documents').select('document_id').eq('client_id',caWs.client_id);
     const {data:txDoc}=await supabase.from('transactions').select('document_id').eq('id',id).maybeSingle();
     if(!txDoc?.document_id || !(linked||[]).some((x:any)=>x.document_id===txDoc.document_id))return NextResponse.json({error:'Transaction not found'},{status:404});
   }
 } else {const {data:p}=await supabase.from('workspaces').select('id').eq('id',tx0.workspace_id).eq('owner_id',user.id).eq('workspace_type','personal').maybeSingle();if(!p)return NextResponse.json({error:'Transaction not found'},{status:404});}
 const allowed=['merchant_name','description','category_id','review_required']; const patch:Record<string,unknown>={}; for(const key of allowed)if(key in body)patch[key]=(body as any)[key];
 if(!Object.keys(patch).length)return NextResponse.json({error:'Nothing to update'},{status:400});
 if('merchant_name' in patch&&(!((typeof patch.merchant_name==='string'))||patch.merchant_name.length>300||!patch.merchant_name.trim()))return NextResponse.json({error:'Invalid merchant name'},{status:400});
 if('merchant_name' in patch&&String(patch.merchant_name).trim()!==String(tx0.merchant_name||'').trim()){patch.merchant_name_source='manual';patch.merchant_name_confidence=1;patch.merchant_name_incomplete=false;}
 if('description' in patch&&(typeof patch.description!=='string'||patch.description.length>2000))return NextResponse.json({error:'Invalid description'},{status:400});
 if('review_required' in patch&&typeof patch.review_required!=='boolean')return NextResponse.json({error:'Invalid review flag'},{status:400});
 if('category_id' in patch&&patch.category_id!==null&&typeof patch.category_id!=='string')return NextResponse.json({error:'Invalid category'},{status:400});
 if('category_id' in patch&&patch.category_id){const {data:category}=await supabase.from('categories').select('id').eq('id',patch.category_id).or('workspace_id.is.null,workspace_id.eq.'+tx0.workspace_id).maybeSingle();if(!category)return NextResponse.json({error:'Category not available in this workspace'},{status:400});patch.category_source='manual';patch.category_confidence=1;patch.category_review_required=false;patch.category_rationale='Confirmed manually in the transaction ledger';}
 if('category_id' in patch&&patch.category_id===null){patch.category_source='manual';patch.category_confidence=null;patch.category_review_required=true;patch.category_rationale='Category cleared manually';}
 const {data:tx,error}=await supabase.from('transactions').update(patch).eq('id',id).eq('workspace_id',tx0.workspace_id).select('id,merchant_raw,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,description,category_id,category_source,category_confidence,category_review_required,category_rationale,review_required').single();
 if(error||!tx)return NextResponse.json({error:'Transaction update rejected'},{status:404});
 if((!caWs||['owner','admin'].includes(caWs.role))&&('merchant_name' in patch||'category_id' in patch)){const merchantKey=String(tx.merchant_raw||tx.merchant_name||'').trim().toLowerCase();if(merchantKey)await supabase.from('merchant_memory').upsert({workspace_id:tx0.workspace_id,merchant_key:merchantKey,canonical_name:String(tx.merchant_name||tx.merchant_raw||''),category_id:tx.category_id||null,updated_by:user.id},{onConflict:'workspace_id,merchant_key'});}
 await createAdminClient().from('audit_logs').insert({workspace_id:tx0.workspace_id,actor_id:user.id,action:'transaction_updated',entity_type:'transaction',entity_id:id,metadata:{fields:Object.keys(patch)}});
 return NextResponse.json({transaction:tx});
}
