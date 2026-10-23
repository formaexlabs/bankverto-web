"use client";
import ActionIcon from '@/app/components/ActionIcon';

import Link from "next/link";
export default function WorkspaceChoice({workspace}:{workspace:{workspace_id:string;workspace_name:string;role:string}}){
 const href=`/ca?workspaceId=${encodeURIComponent(workspace.workspace_id)}`;
 return <Link className="workspace-choice ca-choice" href={href} onClick={()=>{document.cookie=`bankverto_ca_workspace=${encodeURIComponent(workspace.workspace_id)}; Path=/; SameSite=Lax; Secure`;}}><span className="choice-index">CA practice · {workspace.role}</span><h2>{workspace.workspace_name||"CA workspace"}</h2><p>Client documents, review and accounting exports.</p><span className="choice-action">Open practice <span aria-hidden="true"><ActionIcon name="external"/></span></span></Link>;
}
