import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {normalizeTaxRegion} from '@/lib/tax-regions';
function csvCell(v:unknown){const s=String(v??'').replace(/[\r\n]+/g,' ').trim();return '"'+s.replace(/"/g,'""')+'"';}
export async function GET(request:Request){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:workspaces,error:wsError}=await supabase.rpc('get_user_ca_workspaces'); if(wsError||!workspaces?.length)return NextResponse.json({error:'CA Workspace not found'},{status:404});
 const url=new URL(request.url); const requestedWorkspaceId=url.searchParams.get('workspaceId');
 const taxRegion=normalizeTaxRegion(url.searchParams.get('region'));
 const selected=(workspaces||[]).find((w:any)=>requestedWorkspaceId&&w.workspace_id===requestedWorkspaceId);
 if(requestedWorkspaceId&&!selected)return NextResponse.json({error:'CA Workspace not found'},{status:404});
 const selectedWorkspace=selected||workspaces.find((w:any)=>w.role==='admin'||w.role==='owner')||workspaces[0];
 const workspaceId=selectedWorkspace.workspace_id;
 const managers=selectedWorkspace.role==='admin'||selectedWorkspace.role==='owner';
 let query=supabase.from('transactions').select('document_id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,merchant_raw,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,description,transaction_label,transaction_type,payment_rail,identity_type,amount,currency,direction,category_id,confidence,review_required,source_page,source_row').eq('workspace_id',workspaceId).order('transaction_date',{ascending:false}).order('statement_sequence',{ascending:false});
 if(!managers){
   if(!selected.client_id)return NextResponse.json({error:'No client access is assigned'},{status:403});
   const {data:linked,error:linkError}=await supabase.from('client_documents').select('document_id').eq('client_id',selected.client_id);
   if(linkError)return NextResponse.json({error:'Export access check failed'},{status:500});
   const ids=(linked||[]).map((x:any)=>x.document_id);
   if(!ids.length)return NextResponse.json({error:'No documents assigned to this client'},{status:404});
   query=query.in('document_id',ids);
 }
 const {data,error}=await query;
 if(error)return NextResponse.json({error:'Export failed'},{status:500});
 const categories=await supabase.from('categories').select('id,name').or('workspace_id.is.null,workspace_id.eq.'+workspaceId); const names=new Map((categories.data||[]).map(x=>[x.id,x.name]));
 const header=['Tax Region','Statement Row','Transaction Date','Transaction Time','Value Date','Bank Narration (Original)','Bank Reference','Normalized Counterparty / Evidence','Name Evidence Source','Name Confidence','Bank Name Incomplete','Plain-English Transaction','Transaction Type','Payment Rail','Evidence Type','Amount','Currency','Direction','Running Balance','Category','Extraction Confidence','Review Required','Source Page','Source Row'];
 const lines=[header.map(csvCell).join(',')]; for(const r of data||[])lines.push([taxRegion,r.statement_sequence??'',r.transaction_date,r.transaction_time??'',r.value_date??'',r.merchant_raw,r.bank_reference??'',r.merchant_name,r.merchant_name_source??'',r.merchant_name_confidence??'',r.merchant_name_incomplete,r.transaction_label,r.transaction_type,r.payment_rail,r.identity_type,r.amount,r.currency,r.direction,r.running_balance??'',names.get(r.category_id)||'Uncategorized',r.confidence,r.review_required,r.source_page,r.source_row].map(csvCell).join(','));
 const stamp=new Date().toISOString().slice(0,10);
 return new NextResponse('\ufeff'+lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-ca-ledger-'+stamp+'.csv"','Cache-Control':'no-store'}});
}
