import type {SupabaseClient} from '@supabase/supabase-js';
import {indiaCalendarDate} from './india';
import {budgetCommitment,personalCommitments} from './personal-commitments';
import {loadAccountStatementHealth} from './account-statement-health';

export type ReportSection={name:string;note:string;headers:string[];rows:(string|number)[][];status:'available'|'unavailable'|'plan'};
export type ReportScope={from:string;to:string;currency:string|null};
const currencyCode=(v:unknown):v is string=>typeof v==='string'&&/^[A-Z]{3}$/.test(v);
const decimal=(v:unknown):v is string=>typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v);
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
type Row=Record<string,unknown>;
const records=(v:unknown):v is Row[]=>Array.isArray(v)&&v.every(x=>Boolean(x)&&typeof x==='object'&&!Array.isArray(x));
const ranking=(v:unknown):v is {name:string;amount:string;count:number}[]=>records(v)&&v.every(x=>typeof x.name==='string'&&decimal(x.amount)&&count(x.count));
const months=(v:unknown):v is {key:string;inflow:string;outflow:string;spending:string;count:number}[]=>records(v)&&v.every(x=>typeof x.key==='string'&&/^\d{4}-\d{2}$/.test(x.key)&&decimal(x.inflow)&&decimal(x.outflow)&&decimal(x.spending)&&count(x.count));
export function validReportAnalytics(v:unknown):v is {currency:string;currencies:string[];count:number;credits:number;debits:number;inflow:string;outflow:string;net_movement:string;spending:string;categories:{name:string;amount:string;count:number}[];merchants:{name:string;amount:string;count:number}[];months:{key:string;inflow:string;outflow:string;spending:string;count:number}[]} {
 if(!v||typeof v!=='object')return false;
 const a=v as Row;
 return currencyCode(a.currency)&&Array.isArray(a.currencies)&&a.currencies.every(currencyCode)&&count(a.count)&&count(a.credits)&&count(a.debits)&&decimal(a.inflow)&&decimal(a.outflow)&&decimal(a.net_movement)&&decimal(a.spending)&&ranking(a.categories)&&ranking(a.merchants)&&months(a.months);
}
export async function loadPersonalReport(s:SupabaseClient,userId:string,workspaceId:string,scope:ReportScope,today=indiaCalendarDate()){
 const [analytics,documents,completed,failed,reviews,duplicates]=await Promise.all([
  s.rpc('personal_analytics',{p_from:scope.from||null,p_to:scope.to||null,p_currency:scope.currency}),
  s.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId),
  s.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId).eq('status','completed'),
  s.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId).in('status',['failed','awaiting_input']),
  s.from('transactions').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId).eq('review_required',true),
  s.from('transactions').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId).eq('duplicate_candidate',true),
 ]);
 if(analytics.error||!validReportAnalytics(analytics.data)||scope.currency&&analytics.data.currency!==scope.currency)return null;
 const a=analytics.data,currency=a.currency;
 const sourceCounts=[documents,completed,failed,reviews,duplicates].map(r=>r.error||!count(r.count)?null:r.count);
 const month=today.slice(0,7);
 // Planning/coverage are present-day snapshots, not counterfactual historical
 // values for the cash-flow date filter; each section explicitly states scope.
 const [budgets,commitments,accounts]=await Promise.all([
  s.rpc('personal_budget_planning',{p_month:month+'-01'}),
  personalCommitments(s,userId,workspaceId,today),
  s.from('financial_accounts').select('id,name,currency,account_type,active',{count:'exact'}).eq('workspace_id',workspaceId).eq('currency',currency).order('name').limit(24),
 ]);
 const budgetSection:ReportSection={name:'Budgets',note:'Current calendar month '+month+'; active budgets in '+currency+'. Overlapping budgets must not be added together. Future charges are estimates; blank commitment cells mean unavailable or not included.',headers:['Budget','Category','Currency','Available','Spent','Remaining','Estimated commitments','Discretionary remaining'],rows:[],status:'unavailable'};
 if(!budgets.error&&records(budgets.data)&&budgets.data.every(b=>typeof b.name==='string'&&typeof b.category_name==='string'&&(b.category_id===null||typeof b.category_id==='string')&&currencyCode(b.currency)&&decimal(b.allowance)&&decimal(b.spent)&&decimal(b.remaining))){
  budgetSection.status='available';
  budgetSection.rows=budgets.data.filter(b=>b.currency===currency).map(b=>{
   const estimated=commitments.status==='available'?budgetCommitment(commitments.rows,month,{currency,category_id:typeof b.category_id==='string'?b.category_id:null,remaining:String(b.remaining)}):null;
   return [String(b.name),String(b.category_name),currency,String(b.allowance),String(b.spent),String(b.remaining),estimated?.committed??'',estimated?.discretionary??''];
  });
 }
 const commitmentSection:ReportSection={name:'Commitments',note:'Estimated next subscription payments from '+today+'; forecasts, not posted or guaranteed charges. '+currency+' only.',headers:['Counterparty','Estimated date','Currency','Amount'],rows:[],status:commitments.status};
 if(commitments.status==='available')commitmentSection.rows=commitments.rows.filter(r=>r.currency===currency).map(r=>[r.merchant_name,r.estimated_date,r.currency,r.amount]);
 const accountSection:ReportSection={name:'Accounts and coverage',note:'Latest printed closing balance and current fiscal-year coverage through completed months, as at '+today+'. Not a consolidated net worth or historical ending balance.',headers:['Account','Type','State','Currency','Closing balance','Balance date','Missing FY months','Unknown periods','Coverage status'],rows:[],status:'unavailable'};
 if(!accounts.error&&records(accounts.data)&&accounts.count===accounts.data.length&&accounts.data.every(x=>typeof x.id==='string'&&typeof x.name==='string'&&typeof x.account_type==='string'&&typeof x.active==='boolean'&&x.currency===currency)){
  accountSection.status='available';
  // Keep concurrent database reads bounded. Failures remain explicit, never zero.
  const accountRows=accounts.data;
  for(let start=0;start<accountRows.length;start+=6){
   const batch=accountRows.slice(start,start+6);
   const health=await Promise.all(batch.map(x=>loadAccountStatementHealth(s,workspaceId,String(x.id),currency,today).catch(()=>null)));
   batch.forEach((x,i)=>{const h=health[i];accountSection.rows.push([String(x.name),String(x.account_type),x.active?'Active':'Archived',currency,h?.balance??'',h?.balanceDate??'',h?h.missingMonths.join(', ')||'None':'',h?.unknownPeriods??'',h?'FY '+h.year+' through '+h.through:'Unavailable']);});
  }
 }
 const sections:ReportSection[]=[
  {name:'Monthly cash flow',note:'Selected report period; available months are limited by the analytics plan.',headers:['Month','Currency','Money in','Money out','Spending','Rows'],rows:a.months.map(m=>[m.key,currency,m.inflow,m.outflow,m.spending,m.count]),status:'available'},
  budgetSection,commitmentSection,accountSection
 ];
 return {analytics:a,sourceCounts,sections,today,scope};
}
export type PersonalReport=NonNullable<Awaited<ReturnType<typeof loadPersonalReport>>>;
export function personalReportSheets(report:PersonalReport){
 const a=report.analytics,c=a.currency;
 const heading:ReportSection={name:'Report scope',note:'Personal financial review, not an audited financial statement. Workspace-wide, one currency.',headers:['Field','Value'],rows:[['From',report.scope.from||'First record'],['To',report.scope.to||'All available records'],['Currency',c],['Generated on',report.today],['Precision','Amounts beyond Excel numeric precision are preserved as text.']],status:'available'};
 const cash:ReportSection={name:'Cash flow',note:'Selected period; spending excludes confirmed transfers and includes linked refund adjustments.',headers:['Currency','Money in','Money out','Net movement','Spending','Rows','Credits','Debits'],rows:[[c,a.inflow,a.outflow,a.net_movement,a.spending,a.count,a.credits,a.debits]],status:'available'};
 const top=(name:string,items:typeof a.categories):ReportSection=>({name,note:'Selected period; top rankings according to the current analytics plan.',headers:['Name','Currency','Amount','Rows'],rows:items.map(x=>[x.name,c,x.amount,x.count]),status:'available'});
 const quality:ReportSection={name:'Source quality',note:'Workspace-wide, not restricted by the cash-flow period or currency. Blank counts are unavailable.',headers:['Metric','Rows'],rows:['Statements','Completed','Failed or awaiting input','Transactions requiring review','Duplicate candidates'].map((v,i)=>[v,report.sourceCounts[i]??'']),status:report.sourceCounts.every(v=>v!==null)?'available':'unavailable'};
 return [heading,cash,top('Categories',a.categories),top('Counterparties',a.merchants),quality,...report.sections];
}
