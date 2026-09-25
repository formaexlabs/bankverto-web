import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import Brand from "../components/Brand";
import WorkspaceChoice from "./WorkspaceChoice";
import CreateWorkspace from "./CreateWorkspace";

export default async function WorkspacesPage(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const {data:personal}=await s.from("workspaces").select("id").eq("owner_id",user.id).eq("workspace_type","personal").limit(1);
 const {data:ca,error}=await s.rpc("get_user_ca_workspaces");
 return <main className="workspace-picker"><header><Brand/><Link href="/settings">Account settings ↗</Link></header><div className="workspace-picker-heading"><span className="eyebrow">Your Bankverto account</span><h1>Choose your workspace.</h1><p>Personal finances and client work have separate documents, navigation and upload flows.</p></div><div className="workspace-picker-grid">{personal?.length?<Link className="workspace-choice" href="/dashboard"><span className="choice-index">01 / Personal</span><h2>Personal finance</h2><p>Your statements, transactions, analytics and exports.</p><span className="choice-action">Enter personal workspace ↗</span></Link>:null}{(ca||[]).map((w:{workspace_id:string;workspace_name:string;role:string})=><WorkspaceChoice key={w.workspace_id} workspace={w}/>)}</div><CreateWorkspace/>{!personal?.length&&<p className="status warn">Your personal workspace has not been provisioned. Contact support if this persists.</p>}{error&&<p className="status warn">Could not load your CA workspaces. Refresh to try again.</p>}</main>;
}
