import {requestedCAWorkspace} from './ca-workspace-request';
import {validCalendarDate} from './transaction-filters';
import {createClient} from './supabase/server';

export const exportColumns = 'id,document_id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,merchant_raw,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,description,transaction_label,transaction_type,payment_rail,identity_type,amount,currency,direction,category_id,confidence,review_required,source_page,source_row';
export const exportHeaders = ['Statement row','Transaction date','Time','Value date','Original bank narration','Bank reference','Counterparty','Name evidence','Name confidence','Incomplete name','Transaction meaning','Transaction type','Payment rail','Identity type','Amount','Currency','Direction','Running balance','Category','Extraction score','Review required','Source page','Source row'];

export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export async function exportData(request: Request, feature: string, ca = false) {
  const client = await createClient();
  const {data:{user}} = await client.auth.getUser();
  if (!user) return {error:'Sign in to export transactions.', status:401} as const;
  const url = new URL(request.url);
  let workspaceId: string;
  if (ca) {
    const requested = requestedCAWorkspace(request);
    const {data, error} = await client.rpc('get_user_ca_workspaces');
    const memberships = (data ?? []) as {workspace_id:string; role:string; client_id:string|null}[];
    const selected = requested ? memberships.find(w=>w.workspace_id===requested) : memberships.find(w=>['admin','owner'].includes(w.role))||memberships[0];
    if (error || !selected) return {error:'Workspace not found.',status:404} as const;
    if (!['admin','owner'].includes(selected.role) && !selected.client_id) return {error:'Client access is required.',status:403} as const;
    workspaceId = selected.workspace_id;
  } else {
    const {data} = await client.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at').limit(1).maybeSingle();
    if (!data) return {error:'Workspace not found.',status:404} as const;
    workspaceId = data.id;
  }
  const permission = await client.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:feature});
  if (permission.error) return {error:'Could not check export access.',status:503} as const;
  if (permission.data !== true) return {error:'Your plan does not include this export format.',status:403} as const;
  const from=url.searchParams.get('from'), to=url.searchParams.get('to');
  if ([from,to].some(value=>value && !validCalendarDate(value)) || from&&to&&from>to) return {error:'Invalid date range.',status:400} as const;
  let clientId=ca?url.searchParams.get('clientId'):null;
  if(clientId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId))return {error:'Invalid client.',status:400} as const;
  if(ca){
    const {data:memberships}=await client.rpc('get_user_ca_workspaces');
    const membership=((memberships||[]) as {workspace_id:string;role:string;client_id:string|null}[]).find(w=>w.workspace_id===workspaceId);
    if(!membership)return {error:'Workspace not found.',status:404} as const;
    if(!['admin','owner'].includes(membership.role)){
      if(!membership.client_id)return {error:'Client access is required.',status:403} as const;
      if(clientId&&clientId!==membership.client_id)return {error:'Client access denied.',status:403} as const;
      clientId=membership.client_id;
    }
  }
  const rate=await client.rpc('consume_api_quota',{p_bucket:'export'});
  if(rate.error)return {error:'Could not verify export capacity. Please retry.',status:503} as const;
  if(rate.data!==true)return {error:'Too many export requests. Wait a minute and try again.',status:429} as const;
  const result=await client.rpc('export_transaction_snapshot',{p_workspace_id:workspaceId,p_feature:feature,p_from:from||null,p_to:to||null,p_client_id:clientId});
  if(result.error)return {error:result.error.message.includes('export_row_limit')?'This export exceeds 25,000 rows. Choose a smaller date range.':'Export failed. No partial file was downloaded.',status:result.error.message.includes('export_row_limit')?413:503} as const;
  const rows:unknown[][]=(result.data||[]).map((r:Record<string,unknown>)=>[r.statement_sequence,r.transaction_date,r.transaction_time,r.value_date,r.merchant_raw,r.bank_reference,r.merchant_name,r.merchant_name_source,r.merchant_name_confidence,r.merchant_name_incomplete,r.transaction_label,r.transaction_type,r.payment_rail,r.identity_type,r.amount,r.currency,r.direction,r.running_balance,r.category_name??'Uncategorized',r.confidence,r.review_required,r.source_page,r.source_row,...(ca?[r.ledger_account,r.tax_code]:[])]);
  return {rows,workspaceId,snapshot:(result.data||[]) as Record<string,unknown>[],headers:ca?[...exportHeaders,'Ledger account','Tax code']:exportHeaders} as const;
}

