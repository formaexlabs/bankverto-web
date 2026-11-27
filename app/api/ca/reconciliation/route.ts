import {reconciliationUpdate} from '@/lib/request-validation';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";import {recordAudit} from "@/lib/audit";import {createClient} from "@/lib/supabase/server";
async function getCtx(request:Request){const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return null;const {data}=await s.rpc("get_user_ca_workspaces");const xs=data||[];const id=requestedCAWorkspace(request);const w=id?xs.find((x:any)=>x.workspace_id===id):xs.find((x:any)=>x.role==="admin"||x.role==="owner");return w&&["admin","owner"].includes(w.role)?{s,user,w}:null}
export async function GET(request:Request){
 const c=await getCtx(request);
 if(!c)return NextResponse.json({error:"CA Workspace manager access required"},{status:403});
 const p=new URL(request.url).searchParams;
 const rawPage=p.get("page")||"1";
 if(!/^[1-9][0-9]{0,3}$/.test(rawPage))return NextResponse.json({error:"Choose a valid reconciliation page."},{status:400});
 const clientId=p.get("clientId");
 if(clientId&&!/^[0-9a-f-]{36}$/i.test(clientId))return NextResponse.json({error:"Invalid client."},{status:400});
 const page=Number(rawPage),pageSize=100,offset=(page-1)*pageSize;
 let q=c.s.from("ca_reconciliation_items")
  .select(`id,transaction_id,status,note,transactions${clientId?"!inner":""}(transaction_date,merchant_name,description,transaction_label,transaction_type,payment_rail,direction,amount::text,currency${clientId?",documents!inner(client_documents!inner(client_id))":""})`,{count:"exact"})
  .eq("workspace_id",c.w.workspace_id)
  .order("created_at",{ascending:false})
  .order("id",{ascending:false});
 if(clientId)q=q.eq("transactions.documents.client_documents.client_id",clientId);
 if(["open","matched","ignored"].includes(p.get("status")||""))q=q.eq("status",p.get("status"));
 const {data,error,count}=await q.range(offset,offset+pageSize-1);
 if(error||!Number.isSafeInteger(count)||count===null||count<0)return NextResponse.json({error:"Could not verify the complete reconciliation queue."},{status:503});
 return NextResponse.json({items:data||[],total:count,page,pageSize});
}
export async function PATCH(request:Request){const c=await getCtx(request);if(!c)return NextResponse.json({error:"Unauthorized or CA workspace not found"},{status:401});const b=reconciliationUpdate(await request.json().catch(()=>null));if(!b)return NextResponse.json({error:"Provide a valid reconciliation item and status"},{status:400});const patch={status:b.status,resolved_by:b.status==="open"?null:c.user.id,resolved_at:b.status==="open"?null:new Date().toISOString()};const {data,error}=await c.s.from("ca_reconciliation_items").update(patch).eq("id",b.id).eq("workspace_id",c.w.workspace_id).select().single();if(error)return NextResponse.json({error:"Could not update reconciliation item"},{status:400});// The serverless response must not finish before the audit attempt.
await recordAudit(c.s,{workspaceId:c.w.workspace_id,action:"reconciliation_status_changed",entityType:"ca_reconciliation_item",entityId:data.id,metadata:{status:b.status}});return NextResponse.json({item:data})}
