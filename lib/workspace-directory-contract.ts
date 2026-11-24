/** Validate the data used by directory UIs, independently of HTTP status.
 * These are presentation guards, not authorization; server RLS and RPCs remain authoritative.
 */
const obj=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const text=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
const nullableText=(value:unknown)=>value===null||typeof value==='string';
const count=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;

export function validAccountRows(value:unknown):boolean{
 return Array.isArray(value)&&value.every(row=>obj(row)&&text(row.id)&&text(row.name)&&text(row.account_type)&&text(row.currency)&&nullableText(row.institution)&&nullableText(row.last4)&&typeof row.active==='boolean'&&count(row.statementCount))&&new Set(value.map(row=>row.id)).size===value.length;
}
export function validAccountCapacity(value:unknown):boolean{
 return obj(value)&&typeof value.known==='boolean'&&(value.limit===null||count(value.limit))&&nullableText(value.planCode);
}
export function validClientDirectory(value:unknown,selected:string):boolean{
 return obj(value)&&text(value.workspaceId)&&(!selected||value.workspaceId===selected)&&typeof value.canManageClients==='boolean'&&Array.isArray(value.clients)&&value.clients.every(row=>obj(row)&&text(row.id)&&text(row.name)&&nullableText(row.email)&&text(row.status)&&text(row.created_at)&&(row.deletion_started_at===undefined||nullableText(row.deletion_started_at)))&&new Set(value.clients.map(row=>row.id)).size===value.clients.length;
}
