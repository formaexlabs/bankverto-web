import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
function csvCell(value:unknown){const s=String(value??'');return '"'+s.replace(/"/g,'""')+'"';}
export async function GET(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:personal}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at',{ascending:true}).limit(1).maybeSingle();
 if(!personal)return NextResponse.json({error:'Workspace not found'},{status:404});
 const {data,error}=await supabase.from('transactions').select('transaction_date,merchant_raw,merchant_name,description,amount,currency,direction,confidence,review_required').eq('workspace_id',personal.id).order('transaction_date',{ascending:true});
 if(error)return NextResponse.json({error:'Export failed'},{status:500});
 const header=['Date','Merchant Raw','Merchant','Description','Amount','Currency','Direction','Confidence','Review Required'];
 const lines=[header.map(csvCell).join(',')]; for(const row of data||[])lines.push([row.transaction_date,row.merchant_raw,row.merchant_name,row.description,row.amount,row.currency,row.direction,row.confidence,row.review_required].map(csvCell).join(','));
 return new NextResponse('\ufeff'+lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-transactions.csv"','Cache-Control':'no-store'}});
}