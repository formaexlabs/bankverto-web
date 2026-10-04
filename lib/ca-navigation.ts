export function caWorkspaceHref(href:string,workspaceId:string|null):string {
  if(!workspaceId||!href.startsWith('/')||href.startsWith('//'))return href;
  const url=new URL(href,'https://bankverto.invalid');
  const practice=url.pathname==='/ca'||url.pathname.startsWith('/ca/');
  const plans=url.pathname==='/pricing'&&url.searchParams.get('family')==='ca';
  if((practice||plans)&&!url.searchParams.has('workspaceId'))url.searchParams.set('workspaceId',workspaceId);
  return url.pathname+url.search+url.hash;
}
