"use client";
import ActionIcon from '@/app/components/ActionIcon';

import Link from "next/link";
export default function WorkspaceChoice({workspace}:{workspace:{workspace_id:string;workspace_name:string;role:string}}){
 const href=`/ca/clients?workspaceId=${encodeURIComponent(workspace.workspace_id)}`;
 return <Link className="workspace-choice workspace-card ca-choice" href={href} onClick={()=>{document.cookie=`bankverto_ca_workspace=${encodeURIComponent(workspace.workspace_id)}; Path=/; SameSite=Lax; Secure`;}}><span className="workspace-pill violet" style={{alignSelf:"flex-start"}}>CA practice · {workspace.role}</span><h2 className="display-font" style={{fontSize:28}}>{workspace.workspace_name||"CA workspace"}</h2><p>Client documents, 12-month FY strips and TallyPrime exports.</p><span className="choice-action">Open practice <span aria-hidden="true"><ActionIcon name="external"/></span></span></Link>;
}
