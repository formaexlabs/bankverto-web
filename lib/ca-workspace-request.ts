/** Decode a selection hint safely; membership authorization is always separate. */
export function workspaceCookieValue(cookie:string):string{
 const value=cookie.match(/(?:^|;\s*)bankverto_ca_workspace=([^;]*)/)?.[1];
 if(!value)return '';
 try{return decodeURIComponent(value)}catch{return ''}
}

/** A selection hint only. Callers must still authorize against actual memberships. */
export function requestedCAWorkspace(request: Request): string | undefined {
  const explicit = new URL(request.url).searchParams.get('workspaceId');
  if (explicit) return explicit;
  return workspaceCookieValue(request.headers.get('cookie')||'')||undefined;
}
