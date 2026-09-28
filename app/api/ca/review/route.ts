import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const ws=requestedCAWorkspace(request);const {data:members,error:me}=await s.rpc("get_user_ca_workspaces");if(me)return NextResponse.json({error:"Could not resolve CA workspace"},{status:500});
 const w=ws?(members||[]).find((x:any)=>x.workspace_id===ws):(members||[]).find((x:any)=>x.role==="admin")||(members||[])[0];if(!w)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 let q=s.from("transactions").select("id,transaction_date,value_date,transaction_time,bank_reference,running_balance::text,statement_sequence,source_page,source_row,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,transaction_label,transaction_type,payment_rail,identity_type,amount::text,currency,direction,category_id,review_required,ai_confidence,duplicate_candidate,document_id,documents(original_filename,client_documents(client_id,ca_clients(id,name)))").eq("workspace_id",w.workspace_id).eq("review_required",true).order("transaction_date",{ascending:false}).order("statement_sequence",{ascending:false}).limit(200);
 if(w.role!=="admin"&&w.role!=="owner"&&w.client_id)q=q.eq("documents.client_documents.client_id",w.client_id);
 const {data,error}=await q;if(error)return NextResponse.json({error:"Could not load review queue"},{status:500});
 return NextResponse.json({workspace:w,transactions:data||[]});
}
