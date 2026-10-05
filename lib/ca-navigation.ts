export function caWorkspaceHref(href:string,workspaceId:string|null):string {
  if(!workspaceId||!href.startsWith('/')||href.startsWith('//'))return href;
  const url=new URL(href,'https://bankverto.invalid');
  const practice=url.pathname==='/ca'||url.pathname.startsWith('/ca/');
  const plans=url.pathname==='/pricing'&&url.searchParams.get('family')==='ca';
  if((practice||plans)&&!url.searchParams.has('workspaceId'))url.searchParams.set('workspaceId',workspaceId);
  return url.pathname+url.search+url.hash;
}

export function caNavigationMembership<T extends {workspace_id:string;role:string;client_id?:string|null}>(items:T[],requested:string,portal=false):T|undefined{
  if(requested)return items.find(item=>item.workspace_id===requested);
  if(portal){const client=items.find(item=>Boolean(item.client_id));if(client)return client;}
  return items.find(item=>['owner','admin'].includes(item.role))||items[0];
}
