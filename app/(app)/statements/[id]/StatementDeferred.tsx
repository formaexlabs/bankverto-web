import type {SupabaseClient} from '@supabase/supabase-js';
import StatementBalanceCard from './StatementBalanceCard';
import SemanticEnrichmentStatus,{type SemanticStatus} from './SemanticEnrichmentStatus';
import AccountAssignment from './AccountAssignment';
import {resolveStatementDetectedAccount} from '@/lib/bank-account-detection';
import {calculatedStatementBalances} from '@/lib/statement-evidence';
import {balanceDeltas} from '@/lib/balance-deltas';

/**
 * Checks that are not needed to show who owns the statement, where processing stands or the first
 * page of transactions. Each is rendered inside its own Suspense boundary, so the shell streams first.
 * Authorization has already happened in StatementDetail; every query here stays scoped to the
 * document and workspace it was given, and row-level security still applies.
 */

export async function DeferredBalanceCard({supabase:s,documentId,workspaceId,metadata,evidence,pendingCount,count,transactions,ledgerError,statementCurrency}:{
 supabase:SupabaseClient;documentId:string;workspaceId:string;metadata:Record<string,any>|null;evidence:Record<string,any>;
 pendingCount:number;count:number|null;transactions:any[]|null;ledgerError:boolean;statementCurrency:string;
}){
 let calculated:ReturnType<typeof calculatedStatementBalances>=null;
 let balanceAdvisory='';
 if(evidence.verification!=='model_extracted'&&!ledgerError&&!pendingCount&&count&&(evidence.opening_balance==null||evidence.closing_balance==null||evidence.opening_balance_check==='unverifiable'||evidence.closing_balance_check==='unverifiable')){
  const result=await s.rpc('get_statement_balance_advisory',{p_document_id:documentId});
  if(!result.error&&result.data&&['full_running_balance','partial_running_balance','single_running_balance','statement_endpoint'].includes(result.data.basis))calculated=result.data;
  // Compatibility with an older schema or legacy reconciled metadata only.
  if(!calculated&&count<=10000&&(result.error?.code==='PGRST202'||result.error?.code==='42883'||evidence.balance_reconciliation)){
   const balanceRows=[];
   for(let start=0;start<count;start+=500){
    const {data:batch,error:balanceError}=await s.from('transactions').select('statement_sequence,transaction_date,running_balance::text,amount::text,direction,currency').eq('document_id',documentId).eq('workspace_id',workspaceId).order('statement_sequence',{ascending:true}).order('id',{ascending:true}).range(start,Math.min(start+499,count-1));
    if(balanceError||!batch||batch.length!==Math.min(500,count-start)){balanceRows.length=0;break;}
    balanceRows.push(...batch);
   }
   calculated=calculatedStatementBalances(balanceRows,count,evidence);
   if(!calculated&&balanceRows.length===count&&(balanceRows.some(row=>row.running_balance!=null)||evidence.opening_balance!=null||evidence.closing_balance!=null))balanceAdvisory='The available balances and transactions cannot establish consistent endpoints. Compare the original statement; no balance has been guessed.';
  }
  if(!calculated&&result.error&&!balanceAdvisory)balanceAdvisory='Balance evidence could not be checked. Refresh to retry.';
  if(!calculated&&!result.error&&!pendingCount)balanceAdvisory='No consistent balance evidence is available for the statement endpoints. Compare your original statement; no balance has been guessed.';
 }
 const hasUnresolvedBalanceMismatch=evidence.closing_balance_check==='mismatch'||evidence.opening_balance_check==='mismatch'||evidence.net_change_check==='mismatch'||Boolean(metadata?.missing_balance_delta);
 let mismatchRescue:{transactionId:string;sequence:number|null;page:number|null;delta:string;currency:string}|null=null;
 if(hasUnresolvedBalanceMismatch&&Array.isArray(transactions)&&transactions.length>0){
  const deltas=balanceDeltas(transactions as any,documentId);
  const firstDiverging=[...transactions].sort((a,b)=>(a.statement_sequence??0)-(b.statement_sequence??0)).find(t=>{const d=deltas.get(t.id);return Boolean(d&&d!=='0');});
  if(firstDiverging){
   mismatchRescue={
    transactionId:firstDiverging.id,
    sequence:firstDiverging.statement_sequence??null,
    page:firstDiverging.source_page??null,
    delta:deltas.get(firstDiverging.id)!,
    currency:(firstDiverging.currency&&firstDiverging.currency!=='XXX')?firstDiverging.currency:statementCurrency,
   };
  }
 }
 return <StatementBalanceCard evidence={evidence} calculated={calculated} advisory={balanceAdvisory} mismatchRescue={mismatchRescue} statementCurrency={statementCurrency}/>;
}

export async function DeferredSemanticStatus({supabase:s,documentId,locked}:{supabase:SupabaseClient;documentId:string;locked:boolean}){
 const {data,error}=await s.rpc('get_statement_semantic_status',{p_document_id:documentId});
 if(error||!data||!['pending','leased','running','done','interrupted'].includes(data.state)||typeof data.version!=='string'||typeof data.consented!=='boolean'||!Number.isInteger(data.uncertain)||!Number.isInteger(data.skipped))return null;
 return <SemanticEnrichmentStatus documentId={documentId} status={data as SemanticStatus} locked={locked}/>;
}

export async function DeferredMarkdownLink({supabase:s,documentId}:{supabase:SupabaseClient;documentId:string}){
 const {data}=await s.from('document_markdown').select('expires_at').eq('document_id',documentId).maybeSingle();
 return data?<a className="capsule-btn capsule-outline" style={{height:40,padding:"8px 16px",fontSize:13}} href={'/api/documents/'+documentId+'/markdown'}>Download Markdown</a>:null;
}

export async function DeferredAccountAssignment({supabase:s,workspaceId,documentId,value,metadata,originalFilename=null,statementCurrency}:{supabase:SupabaseClient;workspaceId:string;documentId:string;value:string|null;metadata:Record<string,any>|null;originalFilename?:string|null;statementCurrency:string}){
 const {data:accounts}=await s.from('financial_accounts').select('id,name,institution,currency,last4,active').eq('workspace_id',workspaceId).order('active',{ascending:false}).order('created_at');
 const detected=resolveStatementDetectedAccount({filename:originalFilename,metadata});
 return <AccountAssignment documentId={documentId} value={value} accounts={(accounts||[]) as any[]} detectedBankName={detected.bankName} detectedLast4={detected.last4} detectedCurrency={statementCurrency!=='XXX'?statementCurrency:'INR'}/>;
}
