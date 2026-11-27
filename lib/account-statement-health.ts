import type {SupabaseClient} from '@supabase/supabase-js';
import {validCalendarDate} from './transaction-filters';
import {statementBalanceEvidence} from './statement-evidence';
import {financialYearStart} from './fy-statement-coverage';

type Source={review_period_start:string|null;review_period_end:string|null;statement_metadata:Record<string,unknown>|null};
type Period={start:string;end:string;balance:string|null};
export type AccountStatementHealth={year:number;through:string;missingMonths:string[];unknownPeriods:number;balance:string|null;balanceDate:string|null;history:{date:string;balance:string}[]};
const date=(v:unknown):v is string=>typeof v==='string'&&validCalendarDate(v);
const decimal=(v:unknown):v is string=>typeof v==='string'&&/^-?\d{1,16}(?:\.\d{1,4})?$/.test(v);

export function accountStatementHealth(sources:Source[],currency:string,today:string):AccountStatementHealth{
 const year=financialYearStart(new Date(today+'T12:00:00Z'));
 const through=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1,0)).toISOString().slice(0,10);
 const periods:Period[]=[];
 let unknownPeriods=0;
 for(const source of sources){
  const raw=source.statement_metadata||{};
  const m=statementBalanceEvidence(raw);
  const start=source.review_period_start||(m.period_source==='statement_label'?m.period_start:null);
  const end=source.review_period_end||(m.period_source==='statement_label'?m.period_end:null);
  if((typeof m.currency==='string'&&m.currency!==currency)||!date(start)||!date(end)||start>end||end>today){unknownPeriods++;continue;}
  // Only explicitly identified printed balance labels, not inferred net sums.
  const balance=m.currency===currency&&['statement_label_model','statement_summary_model','native_statement_label'].includes(String(raw.closing_balance_source))&&decimal(raw.closing_balance)&&!['ambiguous','mismatch'].includes(m.closing_balance_check)&&!Number(m.review_pending_count||0)?raw.closing_balance:null;
  periods.push({start,end,balance});
 }
 periods.sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
 const missingMonths:string[]=[];
 for(let i=0;i<12;i++){
  const start=new Date(Date.UTC(year,3+i,1)).toISOString().slice(0,10);
  const end=new Date(Date.UTC(year,4+i,0)).toISOString().slice(0,10);
  if(end>through)break;
  let cursor=start;
  for(const p of periods){
   if(p.end<cursor)continue;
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
export async function loadAccountStatementHealth(s:SupabaseClient,workspaceId:string,accountId:string,currency:string,today=new Date().toISOString().slice(0,10)){
 const r=await s.from('documents').select('review_period_start,review_period_end,statement_metadata',{count:'exact'})
  .eq('workspace_id',workspaceId).eq('financial_account_id',accountId).eq('status','completed').limit(1000);
 if(r.error||r.count===null||r.count!==r.data?.length)return null;
 return accountStatementHealth(r.data as Source[],currency,today);
}
