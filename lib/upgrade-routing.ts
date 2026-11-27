export function billingDestination(family:'personal'|'ca',workspaceId?:string,view:'usage'|'plans'='usage'):string {
 const params=new URLSearchParams({tab:'billing'});
 if(view==='plans')params.set('billingView','plans');
 if(family==='ca'&&workspaceId)params.set('workspaceId',workspaceId);
 return (family==='ca'?'/ca/settings':'/settings')+'?'+params;
}
