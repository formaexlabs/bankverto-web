import type {SupabaseClient} from '@supabase/supabase-js';
import {validCalendarDate} from './transaction-filters';
import {statementBalanceEvidence} from './statement-evidence';
import {personalCommitments,budgetCommitment} from './personal-commitments';

export type AccountBalance={id:string;name:string;accountType:string;currency:string;balance:string|null;date:string|null;verified:boolean};
type Statement={review_period_end:string|null;statement_metadata:Record<string,unknown>|null};
export async function latestAccountBalances(s:SupabaseClient,workspaceId:string){
 const accountQuery=await s.from('financial_accounts').select('id,name,account_type,currency',{count:'exact'}).eq('workspace_id',workspaceId).eq('active',true).order('name').limit(100);
 if(accountQuery.error||accountQuery.count===null||accountQuery.count!==accountQuery.data?.length)return null;
 const balances:AccountBalance[]=[];
 for(let i=0;i<accountQuery.data.length;i+=8){
  await Promise.all(accountQuery.data.slice(i,i+8).map(async a=>{
   const account={id:a.id,name:a.name,accountType:a.account_type,currency:a.currency,balance:null as string|null,date:null as string|null,verified:false};
   const r=await s.from('documents').select('review_period_end,statement_metadata',{count:'exact'}).eq('workspace_id',workspaceId).eq('financial_account_id',a.id).eq('status','completed').limit(1000);
   if(r.error||r.count===null||r.count!==r.data?.length){balances.push(account);return;}
   const records=(r.data as Statement[]).map(d=>{
    const evidence=statementBalanceEvidence(d.statement_metadata||{}),date=d.review_period_end||(evidence.period_source==='statement_label'?evidence.period_end:null);
    return {date:typeof date==='string'&&validCalendarDate(date)?date:null,evidence};
   }).filter(d=>d.date).sort((a,b)=>b.date!.localeCompare(a.date!));
   const latest=records[0];
   if(latest){
    account.date=latest.date;
    const tied=records.filter(r=>r.date===latest.date);
    const e=latest.evidence;
    const amount=typeof e.closing_balance==='string'&&/^-?\d{1,16}(?:\.\d{1,4})?$/.test(e.closing_balance)?e.closing_balance:null;
    if(amount!==null&&e.currency===a.currency&&tied.every(r=>r.evidence.closing_balance===amount&&r.evidence.currency===a.currency)&&!['ambiguous','mismatch'].includes(e.closing_balance_check)&&!Number(e.review_pending_count||0)){
     account.balance=amount;account.verified=e.closing_balance_check==='matched'&&e.net_change_check==='matched';
    }
   }
   balances.push(account);
  }));
 }
 return balances.sort((a,b)=>a.name.localeCompare(b.name));
}

type Budget={currency:string;category_id:string|null;remaining:string};
export async function loadPersonalOverview(s:SupabaseClient,userId:string,workspaceId:string,today:string){
 const month=today.slice(0,7),range={p_from:month+'-01',p_to:today};
 const [cash,planning,commitments,accounts]=await Promise.all([
  s.rpc('personal_analytics',range),
  s.rpc('personal_budget_planning',{p_month:month+'-01'}),
  personalCommitments(s,userId,workspaceId,today),
  latestAccountBalances(s,workspaceId)
 ]);
 let cashFlow:null|{currency:string;net_movement:string}[]=null;
 if(!cash.error&&Array.isArray(cash.data?.currencies)&&cash.data.currencies.length<=20){
  const currencies=cash.data.currencies as string[];
  const more=await Promise.all(currencies.filter(c=>c!==cash.data.currency).map(p_currency=>s.rpc('personal_analytics',{...range,p_currency})));
  const summaries=[cash,...more];
  if(summaries.every(r=>!r.error&&typeof r.data?.currency==='string'&&typeof r.data?.net_movement==='string'&&/^-?\d+(?:\.\d+)?$/.test(r.data.net_movement)))cashFlow=summaries.filter(r=>currencies.includes(r.data.currency)).map(r=>({currency:r.data.currency,net_movement:r.data.net_movement}));
 }
 const budgets=!planning.error&&Array.isArray(planning.data)&&planning.data.every((b:Budget)=>typeof b.remaining==='string'&&/^-?\d+(?:\.\d+)?$/.test(b.remaining))?planning.data as Budget[]:null;
 const over=budgets?.filter(b=>Number(b.remaining)<0).length??null;
 const projectedOver=budgets&&commitments.status==='available'?budgets.filter(b=>Number(budgetCommitment(commitments.rows,month,b).discretionary)<0).length:null;
 const renewals=commitments.rows.filter(x=>x.estimated_date.slice(0,7)===month).sort((a,b)=>a.estimated_date.localeCompare(b.estimated_date));
 return {cashFlow,budgetsOver:over,projectedOver,commitmentsStatus:commitments.status,renewals,accounts};
}
