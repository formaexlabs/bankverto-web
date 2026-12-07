import type {SupabaseClient} from '@supabase/supabase-js';
import {validCalendarDate} from './transaction-filters';
import {statementBalanceEvidence} from './statement-evidence';
import {financialYearStart} from './fy-statement-coverage';

type Source={id?:string;review_period_start:string|null;review_period_end:string|null;statement_metadata:Record<string,unknown>|null;tx_min_date?:string|null;tx_max_date?:string|null;tx_last_balance?:string|null};
type Period={start:string;end:string;balance:string|null;inferred:boolean};
export type AccountStatementHealth={year:number;through:string;missingMonths:string[];unknownPeriods:number;balance:string|null;balanceDate:string|null;history:{date:string;balance:string}[]};
const date=(v:unknown):v is string=>typeof v==='string'&&validCalendarDate(v);
const decimal=(v:unknown):v is string=>typeof v==='string'&&/^-?\d{1,16}(?:\.\d{1,4})?$/.test(v);

export function accountStatementHealth(sources:Source[],currency:string,today:string):AccountStatementHealth{
 const currentYear=financialYearStart(new Date(today+'T12:00:00Z'));
 const periods:Period[]=[];
 let unknownPeriods=0;
 for(const source of sources){
  const raw=source.statement_metadata||{};
  const m=statementBalanceEvidence(raw);
  const explicitStart=source.review_period_start||(m.period_source==='statement_label'?m.period_start:null);
  const explicitEnd=source.review_period_end||(m.period_source==='statement_label'?m.period_end:null);
  const inferred=!explicitStart&&!explicitEnd&&date(source.tx_min_date)&&date(source.tx_max_date);
  const start=explicitStart||(inferred?source.tx_min_date!:null);
  const end=explicitEnd||(inferred?source.tx_max_date!:null);
  if((typeof m.currency==='string'&&m.currency!==currency)||!date(start)||!date(end)||start>end||end>today){unknownPeriods++;continue;}
  const explicitBalance=m.currency===currency&&['statement_label_model','statement_summary_model','native_statement_label'].includes(String(raw.closing_balance_source))&&decimal(raw.closing_balance)&&!['ambiguous','mismatch'].includes(m.closing_balance_check)&&!Number(m.review_pending_count||0)?raw.closing_balance:null;
  const balance=explicitBalance??(decimal(source.tx_last_balance)&&(!m.currency||m.currency===currency)?source.tx_last_balance:null);
  periods.push({start,end,balance,inferred});
 }
 periods.sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
 const currentFyStart=`${currentYear}-04-01`;
 const hasCurrentFyData=periods.some(p=>p.end>=currentFyStart);
 const year=periods.length>0&&!hasCurrentFyData
  ?financialYearStart(new Date(periods.at(-1)!.end+'T12:00:00Z'))
  :currentYear;
 const through=year<currentYear
  ?`${year+1}-03-31`
  :new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1,0)).toISOString().slice(0,10);
 const missingMonths:string[]=[];
 for(let i=0;i<12;i++){
  const start=new Date(Date.UTC(year,3+i,1)).toISOString().slice(0,10);
  const end=new Date(Date.UTC(year,4+i,0)).toISOString().slice(0,10);
  if(end>through)break;
  let cursor=start;
  for(const p of periods){
   if(p.end<cursor)continue;
   if(p.inferred&&p.start<=end&&p.end>=start){
    cursor=new Date(Date.parse(p.end+'T00:00:00Z')+86400000).toISOString().slice(0,10);
    if(cursor>end)break;
    continue;
   }
   if(p.start>cursor)break;
   cursor=new Date(Date.parse(p.end+'T00:00:00Z')+86400000).toISOString().slice(0,10);
   if(cursor>end)break;
  }
  if(cursor<=end)missingMonths.push(start.slice(0,7));
 }
 const byDate=new Map<string,Set<string|null>>();
 for(const p of periods){const set=byDate.get(p.end)??new Set();set.add(p.balance);byDate.set(p.end,set);}
 const history=[...byDate.entries()].sort(([a],[b])=>a.localeCompare(b)).flatMap(([date,values])=>{
  const value=values.size===1?[...values][0]:null;
  return value===null?[]:[{date,balance:value}];
 });
 const balanceDate=[...byDate.keys()].sort().at(-1)??null;
 const balance=history.at(-1)?.date===balanceDate?history.at(-1)?.balance??null:null;
 return {year,through,missingMonths,unknownPeriods,balance,balanceDate,history};
}
export async function loadBankAccountStatementHealth(s:SupabaseClient,workspaceId:string,bankAccountId:string,currency:string,today=new Date().toISOString().slice(0,10)){
 const r=await s.from('documents').select('id,review_period_start,review_period_end,statement_metadata',{count:'exact'})
  .eq('workspace_id',workspaceId).eq('bank_account_id',bankAccountId).eq('status','completed').limit(1000);
 if(r.error||r.count===null||r.count!==r.data?.length)return null;
 return accountStatementHealth((r.data||[]) as Source[],currency,today);
}

export async function loadAccountStatementHealth(s:SupabaseClient,workspaceId:string,accountId:string,currency:string,today=new Date().toISOString().slice(0,10)){
 const r=await s.from('documents').select('id,review_period_start,review_period_end,statement_metadata',{count:'exact'})
  .eq('workspace_id',workspaceId).eq('financial_account_id',accountId).eq('status','completed').limit(1000);
 if(r.error||r.count===null||r.count!==r.data?.length)return null;
 const docs=(r.data||[]) as Source[];
 const docIds=docs.map(d=>d.id).filter((id):id is string=>typeof id==='string');
 if(docIds.length>0){
  const txRes=await s.from('transactions')
   .select('document_id,transaction_date,balance,statement_sequence')
   .in('document_id',docIds)
   .order('transaction_date',{ascending:true})
   .order('statement_sequence',{ascending:true})
   .limit(5000);
  if(!txRes.error&&Array.isArray(txRes.data)){
   const bounds=new Map<string,{min:string;max:string;lastBalance:string|null}>();
   for(const tx of txRes.data as {document_id:string;transaction_date:string|null;balance:string|null}[]){
    if(!tx.document_id||!date(tx.transaction_date))continue;
    const prev=bounds.get(tx.document_id);
    if(!prev){
     bounds.set(tx.document_id,{min:tx.transaction_date,max:tx.transaction_date,lastBalance:tx.balance??null});
    }else{
     if(tx.transaction_date<prev.min)prev.min=tx.transaction_date;
     if(tx.transaction_date>=prev.max){
      prev.max=tx.transaction_date;
      if(tx.balance!=null)prev.lastBalance=String(tx.balance);
     }
    }
   }
   for(const doc of docs){
    if(!doc.id)continue;
    const b=bounds.get(doc.id);
    if(b){doc.tx_min_date=b.min;doc.tx_max_date=b.max;doc.tx_last_balance=b.lastBalance;}
   }
  }
 }
 return accountStatementHealth(docs,currency,today);
}
