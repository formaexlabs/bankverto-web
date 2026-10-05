export function billingDestination(family:'personal'|'ca',workspaceId?:string):string {
 return family==='ca'?'/ca/billing'+(workspaceId?'?'+new URLSearchParams({workspaceId}):''):'/billing';
}
