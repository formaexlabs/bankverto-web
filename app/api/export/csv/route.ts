import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
function csvCell(value:unknown){const s=String(value??'');return '"'+s.replace(/"/g,'""')+'"';}
export async function GET(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:personal}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at',{ascending:true}).limit(1).maybeSingle();
 if(!personal)return NextResponse.json({error:'Workspace not found'},{status:404});
 const {data:entitlements,error:entitlementError}=await supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id});
 if(entitlementError)return NextResponse.json({error:'Export entitlement check failed'},{status:500});
 const planCode=entitlements?.[0]?.plan_code;
 if(planCode && planCode!=='personal_free' && !(await supabase.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:personal.id,p_feature_key:'csv_export'})).data)return NextResponse.json({error:'CSV export is not available on the current plan.'},{status:403});
 const {data,error}=await supabase.from('transactions').select('transaction_date,merchant_raw,merchant_name,description,transaction_label,transaction_type,payment_rail,identity_type,amount,currency,direction,category_id,confidence,review_required,source_page,source_row').eq('workspace_id',personal.id).order('transaction_date',{ascending:true});
 if(error)return NextResponse.json({error:'Export failed'},{status:500});
 const categories=await supabase.from('categories').select('id,name').or('workspace_id.is.null,workspace_id.eq.'+personal.id); const names=new Map((categories.data||[]).map(x=>[x.id,x.name]));
 const header=['Date','Bank Narration (Original)','Normalized Counterparty / Evidence','Plain-English Transaction','Transaction Type','Payment Rail','Evidence Type','Amount','Currency','Direction','Category','Extraction Confidence','Review Required','Source Page','Source Row'];
 const lines=[header.map(csvCell).join(',')]; for(const row of data||[])lines.push([row.transaction_date,row.merchant_raw,row.merchant_name,row.transaction_label,row.transaction_type,row.payment_rail,row.identity_type,row.amount,row.currency,row.direction,names.get(row.category_id)||'Uncategorized',row.confidence,row.review_required,row.source_page??'',row.source_row??''].map(csvCell).join(','));
 return new NextResponse('\ufeff'+lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-transactions.csv"','Cache-Control':'no-store'}});
}
