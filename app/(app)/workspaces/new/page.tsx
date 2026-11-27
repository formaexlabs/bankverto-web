
import ActionIcon from '@/app/components/ActionIcon';
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import Brand from "../../../components/Brand";
import CreateWorkspace from "../CreateWorkspace";

export default async function NewWorkspacePage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 return <main className="workspace-picker workspace-setup-page"><header><Brand/><Link className="workspace-header-action" href="/workspaces?choose=1"><span aria-hidden="true"><ActionIcon name="back"/></span> All workspaces</Link></header><section className="workspace-setup-panel"><h1>Give your practice a name.</h1><p>Client records and uploads will stay in this practice workspace. You can return to Personal finance at any time.</p><CreateWorkspace/></section></main>;
}

