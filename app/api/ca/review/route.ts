import {workflowContext,UUID} from '@/lib/workflow-context';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
const PAGE_SIZE=100;
const REVIEW_SELECT=(inner:boolean)=>`id,transaction_date,value_date,transaction_time,bank_reference,running_balance::text,statement_sequence,source_page,source_row,source_serial,source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,manual_description,transaction_label,semantic_model,semantic_counterparty,transaction_type,payment_rail,identity_type,amount::text,currency,direction,category_id,category_source,review_required,ai_confidence,duplicate_candidate,document_id,documents${inner?"!inner":""}(original_filename,client_documents${inner?"!inner":""}(client_id,ca_clients(id,name)))`;
type Cursor={d:string;s:number|null;i:string};
const DATE=/^\d{4}-\d{2}-\d{2}$/;
function encodeCursor(row:{transaction_date:string;statement_sequence:number|null;id:string}){
 return Buffer.from(JSON.stringify({d:row.transaction_date,s:row.statement_sequence??null,i:row.id}),"utf8").toString("base64url");
}
/** Cursors are opaque to clients but still validated field by field before they reach a filter expression. */
function decodeCursor(value:string):Cursor|null{
 try{
  const c=JSON.parse(Buffer.from(value,"base64url").toString("utf8"));
  if(typeof c?.d!=="string"||!DATE.test(c.d)||typeof c.i!=="string"||!UUID.test(c.i))return null;
  if(c.s!==null&&!(Number.isSafeInteger(c.s)))return null;
  return {d:c.d,s:c.s,i:c.i};
 }catch{return null}
}
/** Rows strictly after the cursor in (transaction_date DESC, statement_sequence DESC NULLS LAST, id DESC) order. */
function afterCursor(c:Cursor){
 const same=`transaction_date.eq.${c.d}`;
 return c.s===null
  ?`transaction_date.lt.${c.d},and(${same},statement_sequence.is.null,id.lt.${c.i})`
  :`transaction_date.lt.${c.d},and(${same},statement_sequence.lt.${c.s}),and(${same},statement_sequence.is.null),and(${same},statement_sequence.eq.${c.s},id.lt.${c.i})`;
}
export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const ws=requestedCAWorkspace(request);const {data:members,error:me}=await s.rpc("get_user_ca_workspaces");if(me)return NextResponse.json({error:"Could not resolve CA workspace"},{status:500});
 const w=ws?(members||[]).find((x:any)=>x.workspace_id===ws):(members||[]).find((x:any)=>x.role==="admin"||x.role==="owner");if(!w||!["admin","owner"].includes(w.role))return NextResponse.json({error:"CA Workspace manager access required"},{status:403});
 const params=new URL(request.url).searchParams;
 const clientId=params.get("clientId");
 if(clientId&&!/^[0-9a-f-]{36}$/i.test(clientId))return NextResponse.json({error:"Invalid client."},{status:400});
 const cursorParam=params.get("cursor"),pageParam=params.get("page");
 const cursor=cursorParam?decodeCursor(cursorParam):null;
 if(cursorParam&&!cursor)return NextResponse.json({error:"Invalid cursor."},{status:400});
 if(pageParam!==null&&!/^[1-9][0-9]{0,3}$/.test(pageParam))return NextResponse.json({error:"Invalid page."},{status:400});
 if(cursor&&pageParam!==null)return NextResponse.json({error:"Use either cursor or page."},{status:400});
 const page=pageParam?Number(pageParam):null;
 const inner=Boolean(clientId);
 const scoped=<T extends {eq:Function}>(q:T):T=>{let r:any=q.eq("workspace_id",w.workspace_id).eq("review_required",true);if(clientId)r=r.eq("documents.client_documents.client_id",clientId);return r};
 // Exact total for the whole queue: it never depends on the cursor or the page that is being read.
 const counted=await scoped(s.from("transactions").select(`id,documents${inner?"!inner":""}(client_documents${inner?"!inner":""}(client_id))`,{count:"exact",head:true}) as any);
 if(counted.error||typeof counted.count!=="number")return NextResponse.json({error:"Could not count the review queue"},{status:503});
 let q:any=scoped(s.from("transactions").select(REVIEW_SELECT(inner))).order("transaction_date",{ascending:false}).order("statement_sequence",{ascending:false,nullsFirst:false}).order("id",{ascending:false});
 if(cursor)q=q.or(afterCursor(cursor)).limit(PAGE_SIZE+1);
 else{const from=((page||1)-1)*PAGE_SIZE;q=q.range(from,from+PAGE_SIZE);}
 const {data,error}=await q;if(error)return NextResponse.json({error:"Could not load review queue"},{status:500});
 const rows=(data||[]) as Array<{id:string;transaction_date:string;statement_sequence:number|null}>;
 const items=rows.slice(0,PAGE_SIZE);
 const nextCursor=rows.length>PAGE_SIZE&&items.length?encodeCursor(items[items.length-1]):null;
 const mappings=clientId&&items.length?await s.from('ca_transaction_tally_overrides').select('transaction_id,ledger_account,voucher_type_override').eq('workspace_id',w.workspace_id).eq('client_id',clientId).in('transaction_id',items.map(t=>t.id)):null;
 if(mappings?.error)return NextResponse.json({error:'Could not load client ledger assignments.'},{status:503});
 const byId=new Map((mappings?.data||[]).map((m:{transaction_id:string;ledger_account:string;voucher_type_override:string|null})=>[m.transaction_id,m]));
 const withOverride=items.map(t=>({...t,tallyOverride:byId.get(t.id)||null}));
 return NextResponse.json({workspace:w,items:withOverride,transactions:withOverride,total:counted.count,page:page??null,pageSize:PAGE_SIZE,nextCursor},{headers:{"Cache-Control":"private, no-store"}});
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
