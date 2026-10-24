import {requestedCAWorkspace} from './ca-workspace-request';
import {validCalendarDate} from './transaction-filters';
import {createClient} from './supabase/server';

import {exportHeaders,transactionExportRow} from './export-layout';
export {exportHeaders} from './export-layout';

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
  const documentId=url.searchParams.get('documentId');
  if(documentId){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(documentId))return {error:'Invalid statement.',status:400} as const;
    const {data:document,error:documentError}=await client.from('documents').select('id,workspace_id,status').eq('id',documentId).maybeSingle();
    if(documentError||!document||document.workspace_id!==workspaceId)return {error:'Statement not found.',status:404} as const;
    if(document.status!=='completed')return {error:'Wait for statement processing to finish before exporting.',status:409} as const;
    if(url.searchParams.get('from')||url.searchParams.get('to'))return {error:'Statement exports include the entire statement.',status:400} as const;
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
  const result=documentId?await client.rpc('export_statement_transaction_snapshot',{p_document_id:documentId,p_feature:feature}):await client.rpc('export_transaction_snapshot',{p_workspace_id:workspaceId,p_feature:feature,p_from:from||null,p_to:to||null,p_client_id:clientId});
  if(result.error)return {error:result.error.message.includes('export_row_limit')?(documentId?'This statement exceeds the 25,000-transaction export limit.':'This export exceeds 25,000 rows. Choose a smaller date range.'):'Export failed. No partial file was downloaded.',status:result.error.message.includes('export_row_limit')?413:503} as const;
  const rows:unknown[][]=(result.data||[]).map(transactionExportRow);
  return {rows,workspaceId,snapshot:(result.data||[]) as Record<string,unknown>[],headers:exportHeaders} as const;
}

