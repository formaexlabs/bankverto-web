
import ActionIcon from '@/app/components/ActionIcon';
import Link from "next/link";
import {cookies} from 'next/headers';
import {workspaceResumeDestination} from '@/lib/workspace-resume';
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import Brand from "../../components/Brand";
import WorkspaceChoice from "./WorkspaceChoice";

type CAWorkspace={workspace_id:string;workspace_name:string;role:string};

export default async function WorkspacesPage({searchParams}:{searchParams:Promise<{choose?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login");
 const [{data:personalId,error:personalError},{data:ca,error:caError}]=await Promise.all([
  supabase.rpc("ensure_personal_workspace"),
  supabase.rpc("get_user_ca_workspaces")
 ]);
 const jar=await cookies(),query=await searchParams;
 const destination=workspaceResumeDestination(jar.get("bankverto_last_workspace")?.value,personalError?null:personalId,jar.get("bankverto_ca_workspace")?.value,caError?[]:ca||[],query.choose==="1");
 if(destination)redirect(destination);
 return <main className="workspace-picker">
  <header className="workspace-card" style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:16}}>
   <div style={{display:"flex",alignItems:"center",gap:14}}>
    <Brand/>
    <span className="caldera-chip-lemon">Workspaces</span>
   </div>
   <Link className="workspace-header-action capsule-btn capsule-outline" style={{height:40,padding:"8px 16px",fontSize:13}} href="/settings">Account settings <span aria-hidden="true"><ActionIcon name="external"/></span></Link>
  </header>
  <div className="workspace-card" style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:16}}>
   <div className="workspace-picker-heading">
    <h1 className="caldera-compact-heading">Choose a workspace</h1>
    <p>Switch between your Personal Finance ledger and Chartered Accountant practices.</p>
   </div>
   {ca?.length?<Link className="capsule-btn capsule-primary" href="/workspaces/new">Create another CA workspace <ActionIcon name="external"/></Link>:null}
  </div>
  <div className="workspace-picker-grid">
   {personalId?<Link className="workspace-choice workspace-card personal-choice" href="/overview"><span className="workspace-pill lemon" style={{alignSelf:"flex-start"}}>Personal workspace</span><h2 className="display-font" style={{fontSize:28}}>Personal finance</h2><p>Statements, transactions, subscriptions and exports.</p><span className="choice-action">Open personal workspace <span aria-hidden="true"><ActionIcon name="external"/></span></span></Link>:<div className="workspace-choice workspace-card workspace-unavailable"><span className="workspace-pill grey" style={{alignSelf:"flex-start"}}>Personal finance</span><h2 className="display-font" style={{fontSize:28}}>We couldn’t open this space.</h2><p>Refresh this page to retry. Your data is still private.</p><span className="status warn">{personalError?"Workspace setup could not finish.":"Workspace unavailable."}</span></div>}
   {(ca||[]).map((w:CAWorkspace)=><WorkspaceChoice key={w.workspace_id} workspace={w}/>)}
   {!caError&&!(ca||[]).length?<Link className="workspace-choice workspace-card practice-setup" href="/workspaces/new"><span className="workspace-pill violet" style={{alignSelf:"flex-start"}}>CA practice</span><h2 className="display-font" style={{fontSize:28}}>Create a practice</h2><p>Manage client statements, review and TallyPrime accounting.</p><span className="choice-action">Set up a CA workspace <span aria-hidden="true"><ActionIcon name="external"/></span></span></Link>:null}
  </div>
  {caError?<p className="status warn" role="alert">CA workspaces could not load. Refresh to try again.</p>:null}
 </main>;
}

