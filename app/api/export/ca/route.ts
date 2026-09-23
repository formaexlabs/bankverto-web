import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
function csvCell(v:unknown){const s=String(v??'').replace(/[\r\n]+/g,' ').trim();return '"'+s.replace(/"/g,'""')+'"';}
export async function GET(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:workspaces,error:wsError}=await supabase.rpc('get_user_ca_workspaces'); if(wsError||!workspaces?.length)return NextResponse.json({error:'CA Workspace not found'},{status:404});
 const managers=workspaces.filter((w:any)=>w.role==='admin'||w.role==='owner'); const workspaceId=(managers[0]||workspaces[0]).workspace_id;
 const {data,error}=await supabase.from('transactions').select('transaction_date,merchant_raw,merchant_name,description,amount,currency,direction,category_id,confidence,review_required,source_page,source_row').eq('workspace_id',workspaceId).order('transaction_date',{ascending:true});
 if(error)return NextResponse.json({error:'Export failed'},{status:500});
 const categories=await supabase.from('categories').select('id,name').or('workspace_id.is.null,workspace_id.eq.'+workspaceId); const names=new Map((categories.data||[]).map(x=>[x.id,x.name]));
 const header=['Date','Merchant Raw','Merchant','Description','Amount','Currency','Direction','Category','Confidence','Review Required','Source Page','Source Row'];
 const lines=[header.map(csvCell).join(',')]; for(const r of data||[])lines.push([r.transaction_date,r.merchant_raw,r.merchant_name,r.description,r.amount,r.currency,r.direction,names.get(r.category_id)||'Uncategorized',r.confidence,r.review_required,r.source_page,r.source_row].map(csvCell).join(','));
 const stamp=new Date().toISOString().slice(0,10);
 return new NextResponse('\ufeff'+lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-ca-ledger-'+stamp+'.csv"','Cache-Control':'no-store'}});
}