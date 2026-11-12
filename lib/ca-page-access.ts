export function isRetiredCaPage(pathname:string){
 return ['/ca/invite/accept','/ca/invites','/ca/requests'].includes(pathname);
}

export function caPageAccess(pathname:string,requested:string|null,memberships:{workspace_id:string}[]){
 if(isRetiredCaPage(pathname))return 'retired';
 if(!memberships.length)return 'missing';
 if(requested&&!memberships.some(item=>item.workspace_id===requested))return 'selection_required';
 return 'ready';
}
