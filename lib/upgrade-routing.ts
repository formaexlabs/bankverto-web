export function billingDestination(family:'personal'|'ca',workspaceId?:string,view:'usage'|'plans'='usage'):string {
 const params=new URLSearchParams({tab:'billing'});
 if(view==='plans')params.set('billingView','plans');
 if(family==='ca'&&workspaceId)params.set('workspaceId',workspaceId);
 return (family==='ca'?'/ca/settings':'/settings')+'?'+params;
}

export type GatedCAFeature =
 | 'ca_split_vouchers'
 | 'ca_contra_auto_pairing'
 | 'ca_suspense_roundtrip'
 | 'ca_maker_reviewer_workflow'
 | 'ca_invoice_bill_allocations';

export function caFeatureUpgradeDestination(feature: GatedCAFeature, workspaceId?: string): string {
 const params = new URLSearchParams({ tab: 'billing', billingView: 'plans', feature });
 if (workspaceId) params.set('workspaceId', workspaceId);
 return `/ca/settings?${params}`;
}
