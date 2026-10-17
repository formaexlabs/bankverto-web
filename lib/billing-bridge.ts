import 'server-only';
import {isolatedBillingTestMode} from './legal-business';

export type BillingBridgeAction =
 | 'catalog_status' | 'sync_plan' | 'activate_catalog'
 | 'reserve_subscription' | 'set_subscription_provider'
 | 'change_subscription' | 'cancel_subscription'
 | 'reserve_payg' | 'set_payg_order' | 'authorize_payment'
 | 'apply_webhook';

export type BillingBridgePayload={
 action:BillingBridgeAction;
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

function configuration(){
 const base=process.env.PROCESSING_API_URL?.trim().replace(/\/+$/,'');
 const secret=process.env.PROCESSING_SHARED_SECRET?.trim();
 if(!base||!secret)throw new BillingBridgeError('Trusted billing bridge is not configured.',503);
 return {base,secret};
}

export function billingBridgeConfigured(){
 return Boolean(process.env.PROCESSING_API_URL?.trim()&&process.env.PROCESSING_SHARED_SECRET?.trim());
}

export async function billingBridge<T=Record<string,unknown>>(payload:BillingBridgePayload):Promise<T>{
 const {base,secret}=configuration();
 let response:Response;
 try{
  response=await fetch(base+'/v1/internal/billing',{
   method:'POST',
   headers:{'Authorization':`Bearer ${secret}`,'Content-Type':'application/json',
    ...(isolatedBillingTestMode()&&process.env.PROCESSING_DEPLOYMENT_BYPASS_SECRET
     ?{'x-vercel-protection-bypass':process.env.PROCESSING_DEPLOYMENT_BYPASS_SECRET}:{})},
   body:JSON.stringify(payload),
   cache:'no-store',
   signal:AbortSignal.timeout(25000),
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
