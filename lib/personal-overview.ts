import type {SupabaseClient} from '@supabase/supabase-js';
import {validCalendarDate} from './transaction-filters';
import {personalCommitments} from './personal-commitments';

export type AccountBalance={id:string;name:string;accountType:string;currency:string;balance:string|null;date:string|null;verified:boolean;missingPeriods:number|null;unknownPeriods:number|null};
export type CashFlowRow={currency:string;net_movement:string};
export type LatestActivitySummary={month:string;label:string;shortLabel:string;rows:CashFlowRow[]};

const decimal=/^-?\d{1,16}(?:\.\d{1,4})?$/;
const count=(v:unknown):v is number|null=>v===null||(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=100000);

function monthLabel(ym:string,style:'long'|'short'='long'):string{
 const [y,m]=ym.split('-').map(Number);
 if(!y||!m)return ym;
 return new Intl.DateTimeFormat('en-IN',{month:style==='short'?'short':'short',year:style==='short'?undefined:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));
}

function monthBounds(ym:string):{p_from:string;p_to:string}{
 const [y,m]=ym.split('-').map(Number);
 const lastDay=new Date(Date.UTC(y,m,0)).getUTCDate();
 return {p_from:`${ym}-01`,p_to:`${ym}-${String(lastDay).padStart(2,'0')}`};
}

async function fetchCashFlowForRange(s:SupabaseClient,range:{p_from:string;p_to:string}):Promise<CashFlowRow[]|null>{
 const cash=await s.rpc('personal_analytics',range);
 if(cash.error||!Array.isArray(cash.data?.currencies)||cash.data.currencies.length>20)return null;
 const currencies=cash.data.currencies as string[];
 if(currencies.length===0)return [];
 const more=await Promise.all(currencies.filter(c=>c!==cash.data.currency).map(p_currency=>s.rpc('personal_analytics',{...range,p_currency})));
 const summaries=[cash,...more];
 if(summaries.every(r=>!r.error&&typeof r.data?.currency==='string'&&typeof r.data?.net_movement==='string'&&/^-?\d+(?:\.\d+)?$/.test(r.data.net_movement))){
  return summaries.filter(r=>currencies.includes(r.data.currency)).map(r=>({currency:r.data.currency,net_movement:r.data.net_movement}));
 }
 return null;
}

/** One bounded RPC for every active account; null means unavailable, never a partial list. */
export async function latestAccountBalances(s:SupabaseClient,workspaceId:string):Promise<AccountBalance[]|null>{
 const r=await s.rpc('get_personal_account_balances',{p_workspace_id:workspaceId});
 if(r.error||!Array.isArray(r.data)||r.data.length>100)return null;
 const balances:AccountBalance[]=[];
 for(const a of r.data as Record<string,unknown>[]){
  if(!a||typeof a.id!=='string'||typeof a.name!=='string'||typeof a.accountType!=='string'||typeof a.currency!=='string'
   ||!(a.balance===null||(typeof a.balance==='string'&&decimal.test(a.balance)))
   ||!(a.date===null||(typeof a.date==='string'&&validCalendarDate(a.date)))
   ||typeof a.verified!=='boolean'||!count(a.missingPeriods)||!count(a.unknownPeriods))return null;
  balances.push({id:a.id,name:a.name,accountType:a.accountType,currency:a.currency,balance:a.balance,date:a.date,verified:a.verified&&a.balance!==null,missingPeriods:a.missingPeriods,unknownPeriods:a.unknownPeriods});
 }
 return balances;
}

export async function loadPersonalOverview(s:SupabaseClient,userId:string,workspaceId:string,today:string){
 const month=today.slice(0,7);
 const currentMonthLabel=monthLabel(month,'long');
 const currentMonthShort=monthLabel(month,'short');
 const range={p_from:month+'-01',p_to:today};

 const [cashFlow,commitments,accounts]=await Promise.all([
  fetchCashFlowForRange(s,range),
  personalCommitments(s,userId,workspaceId,today),
  latestAccountBalances(s,workspaceId)
 ]);

 let latestActivity:LatestActivitySummary|null=null;
 if(cashFlow!==null&&cashFlow.length===0){
  const latestRow=await s.from('transactions')
   .select('transaction_date')
   .eq('workspace_id',workspaceId)
   .not('duplicate_candidate','is',true)
   .order('transaction_date',{ascending:false})
   .limit(1)
   .maybeSingle();
  const rawDate=latestRow.data?.transaction_date;
  if(!latestRow.error&&typeof rawDate==='string'&&validCalendarDate(rawDate)){
   const latestMonth=rawDate.slice(0,7);
   if(latestMonth&&latestMonth!==month){
    const fallbackRows=await fetchCashFlowForRange(s,monthBounds(latestMonth));
    if(fallbackRows&&fallbackRows.length>0){
     latestActivity={
      month:latestMonth,
      label:monthLabel(latestMonth,'long'),
      shortLabel:monthLabel(latestMonth,'short'),
      rows:fallbackRows,
     };
    }
   }
  }
 }

 const renewals=commitments.rows.filter(x=>x.estimated_date.slice(0,7)===month).sort((a,b)=>a.estimated_date.localeCompare(b.estimated_date));
 return {cashFlow,latestActivity,currentMonthLabel,currentMonthShort,commitmentsStatus:commitments.status,renewals,accounts};
}
