export function statementHref(id:string,family:'personal'|'ca',workspaceId?:string){
 if(family==='ca'){
  if(!workspaceId)throw new Error('CA statement links require a workspace');
  return `/ca/documents/${encodeURIComponent(id)}?${new URLSearchParams({workspaceId})}`;
 }
 return `/statements/${encodeURIComponent(id)}`;
}
export function settingsHref(family:'personal'|'ca',workspaceId?:string){
 return family==='ca'?'/ca/settings'+(workspaceId?'?'+new URLSearchParams({workspaceId}):''):'/settings';
}
