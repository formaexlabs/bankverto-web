import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import {formatDate} from "@/lib/display-date";
import Link from "next/link";
import ExportControls from "../../../components/ExportControls";
import AccessPanel from "../../../components/AccessPanel";
import {createClient} from "@/lib/supabase/server";
import {cookies} from "next/headers";

function PortalUnavailable(){
 return <main className="page ca-page"><PageHeader iconKey="portal"><div><h1>Client portal</h1><p className="muted">Statements shared with your accounting firm.</p></div></PageHeader><section className="card" role="alert"><h2>Unable to load your portal</h2><p>Please refresh this page. If the problem continues, contact your practice.</p><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></section></main>;
}

export default async function CAPortal({searchParams}:{searchParams:Promise<{workspaceId?:string;page?:string}>}){
 const supabase=await createClient();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError)return <PortalUnavailable/>;
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;

 const query=await searchParams;
 const selected=query.workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const requestedPage=typeof query.page==="string"&&/^\d+$/.test(query.page)?Number(query.page):1;
 const page=Number.isSafeInteger(requestedPage)?Math.min(100000,Math.max(1,requestedPage)):1;
 const pageSize=50;
 let memberQuery=supabase.from("workspace_members").select("workspace_id,client_id,role,workspaces!inner(workspace_type)").eq("user_id",user.id).eq("workspaces.workspace_type","ca").not("client_id","is",null).order("created_at",{ascending:true}).limit(1);
 if(selected)memberQuery=memberQuery.eq("workspace_id",selected);
 const {data:membership,error:membershipError}=await memberQuery.maybeSingle();
 if(membershipError)return <PortalUnavailable/>;
 if(!membership?.workspace_id||!membership.client_id)return <main className="page ca-page"><PageHeader iconKey="portal"><div><h1>No client workspace access</h1><p className="muted">This login has no linked client record. Contact your practice for access.</p></div><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></PageHeader></main>;
 const {data:portalAccess,error:accessError}=await supabase.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:membership.workspace_id,p_feature_key:"client_portal"});
 if(accessError)return <PortalUnavailable/>;
 if(portalAccess!==true)return <main className="page ca-page"><PageHeader iconKey="portal"><div><h1>Client portal</h1><p className="muted">Your statements shared with the practice.</p></div></PageHeader><AccessPanel title="Portal access is not active" description="The practice needs a CA Practice plan or higher to use the client portal. Ask your practice contact to check its subscription." secondary={<Link className="access-secondary" href="/workspaces?choose=1">All workspaces</Link>}/></main>;

 const [{data:client,error:clientError},{data:docs,count,error:docsError}]=await Promise.all([
  supabase.from("ca_clients").select("id,name,status").eq("id",membership.client_id).eq("workspace_id",membership.workspace_id).maybeSingle(),
  supabase.from("documents").select("id,original_filename,status,created_at,client_documents!inner(client_id)",{count:"exact"}).eq("workspace_id",membership.workspace_id).eq("client_documents.client_id",membership.client_id).order("created_at",{ascending:false}).order("id",{ascending:false}).range((page-1)*pageSize,page*pageSize-1),
 ]);
 if(clientError||docsError||!client||!docs||count===null)return <PortalUnavailable/>;
 const pageHref=(target:number)=>"/ca/portal?"+new URLSearchParams({workspaceId:membership.workspace_id,page:String(target)});
 return <main className="page ca-page">
  <PageHeader iconKey="portal"><div><h1>{client.name}</h1><p className="muted">Statements shared with your accounting firm.</p></div><div className="section-actions"><Link className="btn primary" href={`/ca/upload?workspaceId=${membership.workspace_id}&clientId=${client.id}`}>Upload document</Link><Link className="btn" href={"/ca/settings?workspaceId="+membership.workspace_id}>Account</Link></div></PageHeader>
  <div className="grid grid2">
   <div className="card"><div className="muted">Client status</div><strong>{client.status}</strong><p className="muted">Workspace access is scoped to this client.</p></div>
   <div className="card"><div className="muted">Documents</div><div className="metric">{count}</div><p className="muted">Shared with your firm</p></div>
  </div>
  <section className="card section-space"><h2>Shared documents</h2><ExportControls workspaceId={membership.workspace_id} clientId={client.id} managerTools={false}/>{!docs.length?<p className="muted">{count===0?"No documents yet. Upload a statement to share it with the firm.":"No documents on this page. Return to an earlier page to see your statements."}</p>:<TableFrame label="Client portal" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">File</th><th scope="col">Status</th><th scope="col">Added</th></tr></thead><tbody>{docs.map(doc=><tr key={doc.id}><td data-label="File"><Link href={`/ca/documents/${doc.id}?workspaceId=${membership.workspace_id}`}>{doc.original_filename||"Document"}</Link></td><td data-label="Status">{doc.status?.replaceAll("_"," ")||"—"}</td><td data-label="Added">{doc.created_at?formatDate(doc.created_at):"—"}</td></tr>)}</tbody></table></TableFrame>}
   {(page>1||count>pageSize)&&<nav className="section-actions section-space" aria-label="Document pages">{page>1&&<Link className="btn" href={pageHref(page-1)}>Previous page</Link>}<span className="muted">Page {page}</span>{page*pageSize<count&&<Link className="btn" href={pageHref(page+1)}>Next page</Link>}</nav>}
  </section>
 </main>;
}

