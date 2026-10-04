export function caPageAccess(pathname:string,requested:string|null,memberships:{workspace_id:string}[]){
 if(pathname==='/ca/invite/accept')return 'invitation';
 if(!memberships.length)return 'missing';
 if(requested&&!memberships.some(item=>item.workspace_id===requested))return 'selection_required';
 return 'ready';
}
