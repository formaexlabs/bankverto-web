import type {SupabaseClient} from '@supabase/supabase-js';
import {validCalendarDate} from './transaction-filters';

export type ReportCashRow={month:string;currency:string;inflow:string;outflow:string;net:string;transactionCount:number;reviewCount:number};
export type ReportAgingRow={currency:string;direction:'receivable'|'payable';bucket:string;amount:string;invoiceCount:number};
export type CAFinancialReport={cashFlow:ReportCashRow[];invoiceAging:ReportAgingRow[]};
export function reportPeriod(from:string|null|undefined,to:string|null|undefined){
 const today=new Date().toISOString().slice(0,10);
 const defaultStart=new Date(Date.parse(today)-365*86400000).toISOString().slice(0,10);
 const start=from||defaultStart,end=to||today;
 if(!validCalendarDate(start)||!validCalendarDate(end)||start>end||Date.parse(end)-Date.parse(start)>1830*86400000||start<'1800-01-01'||end>'2200-12-31')return null;
 return {from:start,to:end};
}
export async function getCAFinancialReport(s:SupabaseClient,workspaceId:string,clientId:string|null,period:{from:string;to:string}){
 const {data,error}=await s.rpc('get_ca_bank_activity_report',{p_workspace:workspaceId,p_client:clientId,p_from:period.from,p_to:period.to});
 const money=(v:unknown)=>typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v);
 const currency=(v:unknown)=>typeof v==='string'&&/^[A-Z]{3}$/.test(v);
 const count=(v:number)=>Number.isSafeInteger(v)&&v>=0;
 if(error||!Array.isArray(data?.cashFlow)||!Array.isArray(data?.invoiceAging)||
  !data.cashFlow.every((r:ReportCashRow)=>typeof r.month==='string'&&/^[0-9]{4}-[0-9]{2}$/.test(r.month)&&currency(r.currency)&&money(r.inflow)&&money(r.outflow)&&money(r.net)&&count(r.transactionCount)&&count(r.reviewCount))||
  !data.invoiceAging.every((r:ReportAgingRow)=>currency(r.currency)&&['receivable','payable'].includes(r.direction)&&typeof r.bucket==='string'&&money(r.amount)&&count(r.invoiceCount)))return null;
 return data as CAFinancialReport;
}
