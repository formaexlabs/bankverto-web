import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import Brand from "../components/Brand";
import WorkspaceChoice from "./WorkspaceChoice";

type CAWorkspace={workspace_id:string;workspace_name:string;role:string};

export default async function WorkspacesPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login");
 const [{data:personalId,error:personalError},{data:ca,error:caError}]=await Promise.all([
  supabase.rpc("ensure_personal_workspace"),
  supabase.rpc("get_user_ca_workspaces")
 ]);
 return <main className="workspace-picker">
  <header><Brand/><Link href="/settings">Account settings ↗</Link></header>
  <div className="workspace-picker-heading"><h1>Where are you working today?</h1><p>Choose your personal workspace or a CA practice. Each has its own statements and tools.</p></div>
  <div className="workspace-picker-grid">
   {personalId?<Link className="workspace-choice personal-choice" href="/dashboard"><span className="choice-index">Personal finance</span><h2>Personal finances</h2><p>Read statements, review transactions and export your records.</p><span className="choice-action">Open personal workspace <span aria-hidden="true">↗</span></span></Link>:<div className="workspace-choice workspace-unavailable"><span className="choice-index">Personal finance</span><h2>We couldn’t open this space.</h2><p>Refresh this page to retry. Your data is still private.</p><span className="status warn">{personalError?"Workspace setup could not finish.":"Workspace unavailable."}</span></div>}
   {(ca||[]).map((w:CAWorkspace)=><WorkspaceChoice key={w.workspace_id} workspace={w}/>)}
   {!caError&&!(ca||[]).length?<Link className="workspace-choice practice-setup" href="/workspaces/new"><span className="choice-index">CA practice</span><h2>Work with clients.</h2><p>Create a practice to work with client statements and your team.</p><span className="choice-action">Set up a CA workspace <span aria-hidden="true">↗</span></span></Link>:null}
  </div>
  {caError?<p className="status warn" role="alert">CA workspaces could not load. Refresh to try again.</p>:ca?.length?<Link className="workspace-new-link" href="/workspaces/new">Create another CA workspace ↗</Link>:null}
 </main>;
}

