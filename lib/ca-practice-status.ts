import type {SupabaseClient} from '@supabase/supabase-js';

export type PracticeStatus={
 client_id:string;name:string;statements:number;review_rows:number;
 open_reconciliation:number;matched_reconciliation:number;unmapped_rows:number;
 tally_candidates:number;unmatched_invoices:number;
 suspense_amounts:{currency:string;amount:string}[];
};
export async function getPracticeStatus(s:SupabaseClient,workspaceId:string,clientId?:string){
 const {data,error}=await s.rpc('get_ca_practice_workflow_status',{p_workspace:workspaceId,p_client:clientId||null});
 const keys=['statements','review_rows','open_reconciliation','matched_reconciliation','unmapped_rows','tally_candidates','unmatched_invoices'] as const;
 if(error||!Array.isArray(data)||!data.every((r:PracticeStatus)=>typeof r.client_id==='string'&&typeof r.name==='string'&&keys.every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)&&Array.isArray(r.suspense_amounts)&&r.suspense_amounts.every(x=>/^[A-Z]{3}$/.test(x.currency)&&/^\d+(?:\.\d+)?$/.test(x.amount))))return {rows:[] as PracticeStatus[],unavailable:true};
 return {rows:data as PracticeStatus[],unavailable:false};
}
