import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {validCalendarDate} from "@/lib/transaction-filters";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FORMATS=new Set(["csv","xlsx","json"]);

export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in to export transactions."},{status:401});
 const body=await request.json().catch(()=>null) as {format?:unknown;workspaceId?:unknown;clientId?:unknown;from?:unknown;to?:unknown}|null;
 const format=typeof body?.format==="string"?body.format:"";
 if(!FORMATS.has(format))return NextResponse.json({error:"Invalid export format."},{status:400});
 const from=typeof body?.from==="string"&&body.from?body.from:null,to=typeof body?.to==="string"&&body.to?body.to:null;
 if([from,to].some(value=>value&&!validCalendarDate(value))||from&&to&&from>to)return NextResponse.json({error:"Invalid date range."},{status:400});
 let workspaceId:string;
 if(typeof body?.workspaceId==="string"&&body.workspaceId){
  if(!UUID.test(body.workspaceId))return NextResponse.json({error:"Invalid workspace."},{status:400});
  workspaceId=body.workspaceId;
 }else{
  const {data,error}=await s.rpc("ensure_personal_workspace");
  if(error||!data)return NextResponse.json({error:"Personal workspace unavailable."},{status:503});
  workspaceId=data;
 }
 const clientId=body?.clientId===null||body?.clientId===undefined||body?.clientId===""?null:typeof body.clientId==="string"?body.clientId:"invalid";
 if(clientId!==null&&!UUID.test(clientId))return NextResponse.json({error:"Invalid client."},{status:400});
 const {data:exportId,error}=await s.rpc("prepare_transaction_export",{p_workspace_id:workspaceId,p_format:format,p_from:from,p_to:to,p_client_id:clientId});
 if(error||typeof exportId!=="string"){
  const message=String(error?.message||"");
  if(message.includes("export_row_limit"))return NextResponse.json({error:"This export exceeds the 100,000-row background-export limit. Narrow the date range."},{status:413});
  if(message.includes("api_rate_limited"))return NextResponse.json({error:"Too many export requests. Wait a moment before trying again."},{status:429});
  if(message.includes("export_access_denied")||message.includes("client_access"))return NextResponse.json({error:"Export access denied for this workspace or client."},{status:403});
  if(message.includes("invalid_date_range")||message.includes("invalid_client"))return NextResponse.json({error:"Invalid export filters."},{status:400});
  return NextResponse.json({error:"Large export could not be prepared."},{status:503});
 }
 try{
  const {send}=await import("@vercel/queue");
  await send("bankverto-exports",{exportId},{idempotencyKey:`export:${exportId}`});
 }catch{
  await s.rpc("fail_transaction_export_dispatch",{p_export_id:exportId});
  return NextResponse.json({error:"The export was prepared but could not be scheduled. Please try again.",exportId},{status:503});
 }
 return NextResponse.json({exportId,status:"queued",rowCount:null},{status:202});
}

export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const id=new URL(request.url).searchParams.get("id")||"";
 if(!UUID.test(id))return NextResponse.json({error:"Invalid export."},{status:400});
 const {data,error}=await s.from("exports").select("id,format,status,row_count,error_code,created_at,completed_at,expires_at").eq("id",id).eq("requested_by",user.id).maybeSingle();
 if(error||!data)return NextResponse.json({error:"Export not found."},{status:404});
 if(!data.expires_at||!Number.isFinite(Date.parse(data.expires_at))||Date.parse(data.expires_at)<=Date.now())return NextResponse.json({error:"This export has expired. Create a new export."},{status:410});
 return NextResponse.json({
  export:{...data,downloadUrl:data.status==="completed"?`/api/export/jobs/${data.id}/download`:null},
 });
}
