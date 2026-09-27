import {NextResponse} from 'next/server';
import * as XLSX from 'xlsx';
import {createClient} from '@/lib/supabase/server';
export async function GET(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:personal}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at',{ascending:true}).limit(1).maybeSingle();
 if(!personal)return NextResponse.json({error:'Workspace not found'},{status:404});
 const {data:feature,error:featureError}=await supabase.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:personal.id,p_feature_key:'xlsx_export'});
 if(featureError)return NextResponse.json({error:'Export entitlement check failed'},{status:500});
 if(!feature)return NextResponse.json({error:'XLSX export is not available on the current plan.'},{status:403});
 const {data,error}=await supabase.from('transactions').select('transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,merchant_raw,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,description,transaction_label,transaction_type,payment_rail,identity_type,amount,currency,direction,category_id,confidence,review_required,source_page,source_row').eq('workspace_id',personal.id).order('transaction_date',{ascending:false}).order('statement_sequence',{ascending:false});
 if(error)return NextResponse.json({error:'Export failed'},{status:500});
 const categories=await supabase.from('categories').select('id,name').or('workspace_id.is.null,workspace_id.eq.'+personal.id);
 const names=new Map((categories.data||[]).map(x=>[x.id,x.name]));
 const rows=(data||[]).map(r=>({'Statement Row':r.statement_sequence??'','Transaction Date':r.transaction_date,'Transaction Time':r.transaction_time||'','Value Date':r.value_date||'','Bank Narration (Original)':r.merchant_raw||'','Bank Reference':r.bank_reference||'','Normalized Counterparty / Evidence':r.merchant_name||'','Name Evidence Source':r.merchant_name_source||'','Name Confidence':r.merchant_name_confidence==null?'':Number(r.merchant_name_confidence),'Bank Name Incomplete':r.merchant_name_incomplete?'Yes':'No','Plain-English Transaction':r.transaction_label||'','Transaction Type':r.transaction_type||'','Payment Rail':r.payment_rail||'','Evidence Type':r.identity_type||'',Amount:Number(r.amount||0),Currency:r.currency,Direction:r.direction,'Running Balance':r.running_balance==null?'':Number(r.running_balance),Category:names.get(r.category_id)||'Uncategorized','Extraction Confidence':r.confidence==null?'':Number(r.confidence),'Review Required':r.review_required?'Yes':'No','Source Page':r.source_page??'','Source Row':r.source_row??''}));
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.json_to_sheet(rows); ws['!freeze']={xSplit:0,ySplit:1}; ws['!autofilter']={ref:ws['!ref']||'A1:W1'}; XLSX.utils.book_append_sheet(wb,ws,'Transactions');
 const buffer=XLSX.write(wb,{bookType:'xlsx',type:'buffer'}),stamp=new Date().toISOString().slice(0,10);
 return new NextResponse(buffer,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="bankverto-transactions-'+stamp+'.xlsx"','Cache-Control':'no-store'}});
}
