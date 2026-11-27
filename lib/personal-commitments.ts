import type {SupabaseClient} from '@supabase/supabase-js';
import {sumDecimals} from './decimal-format.ts';
export type Commitment={merchant_name:string;currency:string;category_id:string|null;estimated_date:string;amount:string};
export async function personalCommitments(s:SupabaseClient,userId:string,workspaceId:string,today:string){
 const feature=await s.rpc('has_plan_feature',{p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:'subscription_calendar'});
 if(feature.error)return {status:'unavailable' as const,rows:[] as Commitment[]};
 if(feature.data!==true)return {status:'plan' as const,rows:[] as Commitment[]};
 const r=await s.rpc('get_personal_subscription_commitments',{p_today:today});
 if(r.error||!Array.isArray(r.data)||!r.data.every((x:Commitment)=>typeof x.merchant_name==='string'&&/^[A-Z]{3}$/.test(x.currency)&&/^\d+(?:\.\d+)?$/.test(x.amount)&&/^\d{4}-\d{2}-\d{2}$/.test(x.estimated_date)&&x.estimated_date>=today))return {status:'unavailable' as const,rows:[] as Commitment[]};
 return {status:'available' as const,rows:r.data as Commitment[]};
}
export function budgetCommitment(rows:Commitment[],month:string,budget:{currency:string;category_id:string|null;remaining:string}){
 const committed=sumDecimals(rows.filter(r=>r.estimated_date.slice(0,7)===month&&r.currency===budget.currency&&(!budget.category_id||r.category_id===budget.category_id)).map(r=>r.amount));
 return {committed,discretionary:sumDecimals([budget.remaining,committed==='0'?'0':'-'+committed])};
}
