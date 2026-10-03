import Link from "next/link";
import ExportControls from "../../components/ExportControls";
import AppNav from '../../components/AppNav';
import {createClient} from "@/lib/supabase/server";
import {cookies} from "next/headers";

export default async function CAPortal({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;

 const selected=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 let memberQuery=supabase.from("workspace_members").select("workspace_id,client_id,role,workspaces!inner(workspace_type)").eq("user_id",user.id).eq("workspaces.workspace_type","ca").not("client_id","is",null).order("created_at",{ascending:true}).limit(1);
 if(selected)memberQuery=memberQuery.eq("workspace_id",selected);
 const {data:membership}=await memberQuery.maybeSingle();
 if(!membership?.workspace_id||!membership.client_id)return <main className="page"><AppNav /><div className="section-head"><div><div className="eyebrow">CA Client Portal</div><h1>No client workspace access</h1><p className="muted">Your account is not currently linked to a CA client. Ask the firm to assign your account to a client profile.</p></div><Link className="btn" href="/dashboard">Dashboard</Link></div></main>;
 const {data:portalAccess}=await supabase.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:membership.workspace_id,p_feature_key:"client_portal"});
 if(portalAccess!==true)return <main className="page"><AppNav/><section className="card"><div className="eyebrow">CA CLIENT PORTAL</div><h1>Portal access is not active</h1><p className="muted">The accounting workspace needs CA Practice or higher to provide client-portal access.</p><Link className="btn" href="/dashboard">Back to dashboard</Link></section></main>;

 const [{data:client},{data:docs},{data:requests}]=await Promise.all([
  supabase.from("ca_clients").select("id,name,status").eq("id",membership.client_id).eq("workspace_id",membership.workspace_id).maybeSingle(),
  supabase.from("client_documents").select("document_id,documents!inner(id,original_filename,status,created_at)").eq("client_id",membership.client_id).order("created_at",{ascending:false}).limit(50),
  supabase.from("ca_document_requests").select("id,title,description,status,due_at,created_at").eq("client_id",membership.client_id).order("created_at",{ascending:false}).limit(50)
 ]);
 if(!client)return <main className="page"><div className="status warn">Client profile is unavailable.</div></main>;
 return <main className="page"><AppNav/>
  <div className="section-head"><div><div className="eyebrow">CA Client Portal</div><h1>{client.name}</h1><p className="muted">Your shared documents and requests from the accounting firm.</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn primary" href={`/upload?ca=1&workspaceId=${membership.workspace_id}&clientId=${client.id}`}>Upload document</Link><Link className="btn" href="/settings">Account</Link></div></div>
  <div className="grid grid3">
   <div className="card"><div className="muted">Client status</div><strong>{client.status}</strong><p className="muted">Workspace access is scoped to this client.</p></div>
   <div className="card"><div className="muted">Documents</div><div className="metric">{docs?.length||0}</div><p className="muted">Shared with your firm</p></div>
   <div className="card"><div className="muted">Open requests</div><div className="metric">{(requests||[]).filter((x:any)=>x.status!=="completed").length}</div><p className="muted">Items requiring attention</p></div>
  </div>
  <section className="card" style={{marginTop:20}}><h2>Document requests</h2>{!requests?.length?<p className="muted">No document requests.</p>:<div className="table-wrap"><table className="mobile-card-table"><thead><tr><th>Request</th><th>Status</th><th>Due</th><th>Created</th><th></th></tr></thead><tbody>{requests.map((x:any)=><tr key={x.id}><td data-label="Request"><strong>{x.title}</strong>{x.description&&<div className="muted">{x.description}</div>}</td><td data-label="Status">{x.status}</td><td data-label="Due">{x.due_at?new Date(x.due_at).toLocaleDateString():"—"}</td><td data-label="Created">{new Date(x.created_at).toLocaleDateString()}</td><td data-label="Action">{x.status!=="completed"&&x.status!=="cancelled"?<Link className="btn" href={`/upload?ca=1&workspaceId=${membership.workspace_id}&clientId=${client.id}&requestId=${x.id}`}>Upload</Link>:null}</td></tr>)}</tbody></table></div>}</section>
  <section className="card" style={{marginTop:20}}><h2>Shared documents</h2><ExportControls workspaceId={membership.workspace_id} clientId={client.id}/>{!docs?.length?<p className="muted">No documents yet. Upload a statement to share it with the firm.</p>:<div className="table-wrap"><table className="mobile-card-table"><thead><tr><th>File</th><th>Status</th><th>Added</th></tr></thead><tbody>{docs.map((x:any)=><tr key={x.document_id}><td data-label="File"><Link href={`/statements/${x.document_id}`}>{x.documents?.original_filename||"Document"}</Link></td><td data-label="Status">{x.documents?.status||"—"}</td><td data-label="Added">{x.documents?.created_at?new Date(x.documents.created_at).toLocaleDateString():"—"}</td></tr>)}</tbody></table></div>}</section>
 </main>;
}
