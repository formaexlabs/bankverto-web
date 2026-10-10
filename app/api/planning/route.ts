import {indiaCalendarDate} from '@/lib/india';
import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';
import {validCalendarDate} from '@/lib/transaction-filters';
import {sumDecimals} from '@/lib/decimal-format';

const MONEY=/^\d{1,15}(?:\.\d{1,2})?$/;
export async function GET(request:Request){
  const ctx=await workflowContext(request);if('error' in ctx)return ctx.error;
  if(ctx.ca)return NextResponse.json({error:'Open planning in your Personal workspace.'},{status:400});
  const {data,error}=await ctx.s.from('personal_planning_records').select('id,kind,name,currency,current_amount::text,target_amount::text,target_date,as_of,annual_rate::text,monthly_payment::text').eq('workspace_id',ctx.workspaceId).order('updated_at',{ascending:false}).limit(501);
  if(error)return NextResponse.json({error:'Planning records could not load.'},{status:503});
  if((data||[]).length>500)return NextResponse.json({error:'Planning totals exceed 500 records. Remove unused records before calculating totals.'},{status:413});
  const grouped=new Map<string,string[]>();
  for(const record of data||[])if(record.kind!=='goal')grouped.set(record.currency,[...(grouped.get(record.currency)||[]),(record.kind==='liability'?'-':'')+record.current_amount]);
  return NextResponse.json({records:data||[],netWorth:[...grouped].map(([currency,values])=>({currency,total:sumDecimals(values)}))},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
  const ctx=await workflowContext(request);if('error' in ctx)return ctx.error;
  if(ctx.ca)return NextResponse.json({error:'Planning belongs to the Personal workspace.'},{status:400});
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
  const text=(key:string)=>typeof body?.[key]==='string'?(body[key] as string).trim():'';
  const id=text('id'),kind=text('kind'),name=text('name'),currency=text('currency').toUpperCase(),current=text('currentAmount'),target=text('targetAmount'),date=text('targetDate'),asOf=text('asOf'),rate=text('annualRate'),payment=text('monthlyPayment');
  if(!['goal','asset','liability'].includes(kind)||!name||name.length>120||!/^[A-Z]{3}$/.test(currency)||!MONEY.test(current)||kind==='goal'&&(!MONEY.test(target)||!/[1-9]/.test(target))||target&&(!MONEY.test(target)||!/[1-9]/.test(target))||date&&!validCalendarDate(date)||!validCalendarDate(asOf)||asOf>indiaCalendarDate()||id&&!UUID.test(id)||rate&&(!/^\d{1,3}(?:\.\d{1,4})?$/.test(rate)||Number(rate)>100)||payment&&(!MONEY.test(payment)||!/[1-9]/.test(payment)))return NextResponse.json({error:'Check the name, currency, amounts and dates. Snapshot dates cannot be in the future.'},{status:400});
  const values={name,current_amount:current,target_amount:target||null,target_date:date||null,as_of:asOf,annual_rate:kind==='liability'&&rate?rate:null,monthly_payment:kind==='liability'&&payment?payment:null};
  const result=id?await ctx.s.from('personal_planning_records').update(values).eq('id',id).eq('workspace_id',ctx.workspaceId).eq('kind',kind).eq('currency',currency).select('id').maybeSingle():await ctx.s.from('personal_planning_records').insert({...values,workspace_id:ctx.workspaceId,kind,currency,created_by:ctx.user.id}).select('id').single();
  if(result.error)return NextResponse.json({error:'The planning record could not be saved.'},{status:503});
  if(!result.data)return NextResponse.json({error:'Record not found. Keep its original type and currency when editing.'},{status:404});
  return NextResponse.json({id:result.data.id},{status:id?200:201});
}
export async function DELETE(request:Request){
  const ctx=await workflowContext(request);if('error' in ctx)return ctx.error;
  if(ctx.ca)return NextResponse.json({error:'Planning belongs to the Personal workspace.'},{status:400});
  const id=new URL(request.url).searchParams.get('id')||'';
  if(!UUID.test(id))return NextResponse.json({error:'Invalid planning record.'},{status:400});
  const {data,error}=await ctx.s.from('personal_planning_records').delete().eq('id',id).eq('workspace_id',ctx.workspaceId).select('id').maybeSingle();
  if(error)return NextResponse.json({error:'The record could not be deleted.'},{status:503});
  if(!data)return NextResponse.json({error:'Record not found.'},{status:404});
  return NextResponse.json({ok:true});
}
