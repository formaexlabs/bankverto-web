import {workflowContext,UUID} from '@/lib/workflow-context';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const ws=requestedCAWorkspace(request);const {data:members,error:me}=await s.rpc("get_user_ca_workspaces");if(me)return NextResponse.json({error:"Could not resolve CA workspace"},{status:500});
 const w=ws?(members||[]).find((x:any)=>x.workspace_id===ws):(members||[]).find((x:any)=>x.role==="admin"||x.role==="owner");if(!w||!["admin","owner"].includes(w.role))return NextResponse.json({error:"CA Workspace manager access required"},{status:403});
 const clientId=new URL(request.url).searchParams.get("clientId");
 if(clientId&&!/^[0-9a-f-]{36}$/i.test(clientId))return NextResponse.json({error:"Invalid client."},{status:400});
 let q=s.from("transactions").select(`id,transaction_date,value_date,transaction_time,bank_reference,running_balance::text,statement_sequence,source_page,source_row,source_serial,source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,manual_description,transaction_label,semantic_model,semantic_counterparty,transaction_type,payment_rail,identity_type,amount::text,currency,direction,category_id,category_source,review_required,ai_confidence,duplicate_candidate,document_id,documents${clientId?"!inner":""}(original_filename,client_documents${clientId?"!inner":""}(client_id,ca_clients(id,name)))`).eq("workspace_id",w.workspace_id).eq("review_required",true).order("transaction_date",{ascending:false}).order("statement_sequence",{ascending:false}).limit(200);
 if(clientId)q=q.eq("documents.client_documents.client_id",clientId);
 const {data,error}=await q;if(error)return NextResponse.json({error:"Could not load review queue"},{status:500});
 const mappings=clientId&&data?.length?await s.from('ca_transaction_tally_overrides').select('transaction_id,ledger_account,voucher_type_override').eq('workspace_id',w.workspace_id).eq('client_id',clientId).in('transaction_id',(data||[]).map((t:{id:string})=>t.id)):null;
 if(mappings?.error)return NextResponse.json({error:'Could not load client ledger assignments.'},{status:503});
 const byId=new Map((mappings?.data||[]).map((m:{transaction_id:string;ledger_account:string;voucher_type_override:string|null})=>[m.transaction_id,m]));
 return NextResponse.json({workspace:w,transactions:(data||[]).map((t:{id:string})=>({...t,tallyOverride:byId.get(t.id)||null}))});
}

export async function POST(request:Request){
 const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
 if(!ctx.ca||!ctx.clientId)return NextResponse.json({error:'Select a single client.'},{status:400});
 const b=await request.json().catch(()=>null);
 if(!b||typeof b.transactionId!=='string'||!UUID.test(b.transactionId)||b.ledgerAccount!==null&&(typeof b.ledgerAccount!=='string'||!b.ledgerAccount.trim()||b.ledgerAccount.length>160)||b.voucherType!==null&&!['Payment','Receipt','Contra'].includes(b.voucherType))return NextResponse.json({error:'Choose a valid client ledger and voucher type.'},{status:400});
 const result=await ctx.s.rpc('set_ca_transaction_tally_override',{p_workspace:ctx.workspaceId,p_client:ctx.clientId,p_transaction:b.transactionId,p_ledger:b.ledgerAccount,p_voucher:b.voucherType});
 if(result.error)return NextResponse.json({error:'Could not save ledger assignment. Confirm the chart and unlocked source.'},{status:409});
 return NextResponse.json({ok:true});
}
