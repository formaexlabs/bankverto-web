import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import {formatDate} from "@/lib/display-date";
import Link from "next/link";
import ExportControls from "../../components/ExportControls";
import AccessPanel from "../../components/AccessPanel";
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
 if(!membership?.workspace_id||!membership.client_id)return <main className="page ca-page"><AppNav /><PageHeader><div><h1>No client workspace access</h1><p className="muted">Your account has no assigned client. Ask the practice to link your account to your client record.</p></div><Link className="btn" href="/workspaces">All workspaces</Link></PageHeader></main>;
 const {data:portalAccess}=await supabase.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:membership.workspace_id,p_feature_key:"client_portal"});
 if(portalAccess!==true)return <main className="page ca-page"><AppNav/><PageHeader><div><h1>Client portal</h1><p className="muted">Your statements shared with the practice.</p></div></PageHeader><AccessPanel title="Portal access is not active" description="The practice needs a CA Practice plan or higher to use the client portal. Ask your practice contact to check its subscription." secondary={<Link className="access-secondary" href="/workspaces">All workspaces</Link>}/></main>;

 const [{data:client},{data:docs}]=await Promise.all([
  supabase.from("ca_clients").select("id,name,status").eq("id",membership.client_id).eq("workspace_id",membership.workspace_id).maybeSingle(),
  supabase.from("client_documents").select("document_id,documents!inner(id,original_filename,status,created_at)").eq("client_id",membership.client_id).order("created_at",{ascending:false}).limit(50),
 ]);
 if(!client)return <main className="page ca-page"><div className="status warn">Client profile is unavailable.</div></main>;
 return <main className="page ca-page"><AppNav/>
  <PageHeader><div><h1>{client.name}</h1><p className="muted">Statements shared with your accounting firm.</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn primary" href={`/ca/upload?workspaceId=${membership.workspace_id}&clientId=${client.id}`}>Upload document</Link><Link className="btn" href={"/ca/settings?workspaceId="+membership.workspace_id}>Account</Link></div></PageHeader>
  <div className="grid grid2">
   <div className="card"><div className="muted">Client status</div><strong>{client.status}</strong><p className="muted">Workspace access is scoped to this client.</p></div>
   <div className="card"><div className="muted">Documents</div><div className="metric">{docs?.length||0}</div><p className="muted">Shared with your firm</p></div>
  </div>
  <section className="card section-space"><h2>Shared documents</h2><ExportControls workspaceId={membership.workspace_id} clientId={client.id}/>{!docs?.length?<p className="muted">No documents yet. Upload a statement to share it with the firm.</p>:<TableFrame label="Client portal" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">File</th><th scope="col">Status</th><th scope="col">Added</th></tr></thead><tbody>{docs.map((x:any)=><tr key={x.document_id}><td data-label="File"><Link href={`/ca/documents/${x.document_id}?workspaceId=${membership.workspace_id}`}>{x.documents?.original_filename||"Document"}</Link></td><td data-label="Status">{x.documents?.status||"—"}</td><td data-label="Added">{x.documents?.created_at?formatDate(x.documents.created_at):"—"}</td></tr>)}</tbody></table></TableFrame>}</section>
 </main>;
}

