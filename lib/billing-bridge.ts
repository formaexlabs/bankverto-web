import 'server-only';
import {serviceBridgeConfiguration} from '@/lib/billing-readiness';

export type BillingBridgeAction =
 | 'catalog_status' | 'sync_plan' | 'activate_catalog' | 'currency_catalog' | 'resolve_price'
 | 'reserve_subscription' | 'set_subscription_provider'
 | 'change_subscription' | 'cancel_subscription'
 | 'reserve_payg' | 'set_payg_order' | 'authorize_payment'
 | 'apply_webhook';

export type BillingBridgePayload={
 action:BillingBridgeAction;
 currency?:string;
 actor_id?:string;
 plan_id?:string;
 workspace_id?:string;
 subscription_id?:string;
 payment_id?:string;
 pack_id?:string;
 provider_id?:string;
 idempotency_key?:string;
 immediate?:boolean;
 metadata?:Record<string,unknown>;
 event_id?:string;
 event_name?:string;
 event_created_at?:number;
 event_payload?:Record<string,unknown>;
};

export class BillingBridgeError extends Error {
 status:number;
 constructor(message:string,status:number){super(message);this.name='BillingBridgeError';this.status=status}
}

export function billingBridgeConfigured(){
 return Boolean(serviceBridgeConfiguration());
}

export async function billingBridge<T=Record<string,unknown>>(payload:BillingBridgePayload,timeoutMs=25000):Promise<T>{
 const service=serviceBridgeConfiguration();
 if(!service)throw new BillingBridgeError('Trusted billing bridge is not configured.',503);
 let response:Response;
 try{
  response=await fetch(service.base+'/v1/internal/billing',{
   method:'POST',
   headers:{...service.headers,'Content-Type':'application/json'},
   body:JSON.stringify(payload),
   redirect:'error',cache:'no-store',
   signal:AbortSignal.timeout(timeoutMs),
  });
 }catch{
  throw new BillingBridgeError('Trusted billing bridge is unavailable.',503);
 }
 const data=await response.json().catch(()=>({}));
 if(!response.ok){
  const detail=typeof data?.detail==='string'?data.detail:'Trusted billing mutation failed.';
  throw new BillingBridgeError(detail,response.status);
 }
 return data as T;
}

