import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {exportData} from '@/lib/exports';
import {accountingImportCsv} from '@/lib/accounting-import-csv';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const dynamic='force-dynamic';
const HEADERS={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};

/** One completed CA client bank statement => one provider-compatible manual CSV.
 * No provider OAuth and no external data transmission.
 */
export async function GET(request:Request){
 const context=await caInvoiceContext(request);
 if(!context)return NextResponse.json({error:'CA workspace manager access required.'},{status:403,headers:HEADERS});
 const p=new URL(request.url).searchParams,target=p.get('provider');
 const documentId=p.get('documentId')||'',clientId=p.get('clientId')||'';
 if(!['quickbooks','xero'].includes(target||'')||!UUID.test(documentId)||!UUID.test(clientId))
  return NextResponse.json({error:'Select a supported provider, CA client and statement.'},{status:400,headers:HEADERS});
 const {s,workspaceId}=context;
 const [{data:relation,error:relationError},{data:document,error:documentError}]=await Promise.all([
  s.from('client_documents').select('document_id').eq('client_id',clientId).eq('document_id',documentId).maybeSingle(),
  s.from('documents').select('id,status').eq('id',documentId).eq('workspace_id',workspaceId).maybeSingle()
 ]);
 if(relationError||documentError||!relation||!document||document.status!=='completed')
  return NextResponse.json({error:'Select a completed statement belonging to the chosen client.'},{status:403,headers:HEADERS});
 // Existing exportData verifies manager membership, workspace isolation, client
 // assignment, csv_export plan entitlement, quota and bounded DB snapshot.
 const result=await exportData(request,'csv_export',true);
 if('error' in result)return NextResponse.json({error:result.error},{status:result.status,headers:HEADERS});
 if(result.workspaceId!==workspaceId)return NextResponse.json({error:'Workspace selection changed.'},{status:403,headers:HEADERS});
 const rows=result.snapshot.filter(row=>row.document_id===documentId);
 try{
  const built=accountingImportCsv(rows,target as 'quickbooks'|'xero');
  return new NextResponse(built.csv,{status:200,headers:{...HEADERS,
   'Content-Type':'text/csv; charset=utf-8',
   'Content-Disposition':`attachment; filename="bankverto-${target}-bank-import.csv"`,
   'X-Bankverto-Export-Count':String(built.rows),
   'X-Bankverto-Currency':built.currency,
  }});
 }catch(e){
  const message=e instanceof Error?e.message:'';
  const codes:Record<string,string>={
   no_statement_transactions:'This statement has no exportable transactions.',
   statement_import_row_limit:'This import exceeds 1,000 transactions. Split the source statement before importing.',
   mixed_currency_bank_statement:'Choose a statement with only one account currency.',
   quickbooks_csv_350kb_limit:'QuickBooks CSV limit is 350 KB. Export a shorter statement.',
  };
  return NextResponse.json({error:codes[message]||'Statement data could not be mapped safely for accounting import.'},
   {status:message==='statement_import_row_limit'||message==='quickbooks_csv_350kb_limit'?413:422,headers:HEADERS});
 }
}
