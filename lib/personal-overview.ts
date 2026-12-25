import type {SupabaseClient} from '@supabase/supabase-js';
import {validCalendarDate} from './transaction-filters';
import {personalCommitments} from './personal-commitments';

export type AccountBalance={id:string;name:string;accountType:string;currency:string;balance:string|null;date:string|null;verified:boolean;missingPeriods:number|null;unknownPeriods:number|null};
const decimal=/^-?\d{1,16}(?:\.\d{1,4})?$/;
const count=(v:unknown):v is number|null=>v===null||(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=100000);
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
 const month=today.slice(0,7),range={p_from:month+'-01',p_to:today};
 const [cash,commitments,accounts]=await Promise.all([
  s.rpc('personal_analytics',range),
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
 const renewals=commitments.rows.filter(x=>x.estimated_date.slice(0,7)===month).sort((a,b)=>a.estimated_date.localeCompare(b.estimated_date));
 return {cashFlow,commitmentsStatus:commitments.status,renewals,accounts};
}
