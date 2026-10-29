import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){
 const client=await createClient();const {data:{user}}=await client.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});
 const body=await request.json().catch(()=>null);
 if(!body||typeof body.documentId!=='string'||!UUID.test(body.documentId))return NextResponse.json({error:'Invalid statement reference.'},{status:400,headers});
 if(body.action==='read'){
  const {data,error}=await client.from('processing_partial_drafts').select('draft,manual_dates').eq('document_id',body.documentId).maybeSingle();
  if(error||!data)return NextResponse.json({error:'Partial draft unavailable.'},{status:404,headers});
  const draft=data.draft as {rows:Record<string,unknown>[];missing_positions:number[]};
  return NextResponse.json({total:draft.rows.length,verified:draft.rows.length-draft.missing_positions.length,missing:draft.missing_positions.map(position=>({position,...Object.fromEntries(['description','amount','currency','direction','running_balance'].map(key=>[key,draft.rows[position-1][key]])),date:data.manual_dates[String(position)]||''}))},{headers});
 }
 if(body.action!=='complete'||!Number.isSafeInteger(body.position)||body.position<1||body.position>5000||typeof body.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.date)||typeof body.reason!=='string'||body.reason.trim().length<10||body.reason.length>500)return NextResponse.json({error:'Enter the source date and a reason of 10–500 characters.'},{status:400,headers});
 const result=await client.rpc('complete_partial_date',{p_document:body.documentId,p_position:body.position,p_date:body.date,p_reason:body.reason});
 if(result.error||result.data!==true)return NextResponse.json({error:'This date could not be saved. Check the source, access and statement state.'},{status:409,headers});
 return NextResponse.json({saved:true},{headers});
}
