/** Browser preference only: access still comes from fresh server membership. */
export function workspaceResumeDestination(mode:string|undefined,personalId:string|null|undefined,selected:string|undefined,memberships:readonly {workspace_id:string;role:string}[],choose:boolean):string|null {
 if(choose)return null;
 if(mode==='personal'&&personalId)return '/dashboard';
 if(mode!=='ca'||!selected)return null;
 const membership=memberships.find(item=>item.workspace_id===selected);
 if(!membership)return null;
 const path=['owner','admin'].includes(membership.role)?'/ca':'/ca/portal';
 return path+'?'+new URLSearchParams({workspaceId:membership.workspace_id});
}
