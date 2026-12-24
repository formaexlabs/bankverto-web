import 'server-only';
import {after} from 'next/server';
import {fetchRazorpaySubscription,razorpayCancelSubscription} from '../razorpay';
import {createServiceAdmin} from '../supabase/service-admin';

const ENDED=['cancelled','completed','expired'];
const BATCH=5;
/** Longer than the slowest fetch, cancel and re-fetch of one row. */
const LEASE_MS=120_000;

type Database=ReturnType<typeof createServiceAdmin>;
type Owed={id:string;razorpay_subscription_id:string|null;metadata:Record<string,unknown>|null};
type Scope={user_id:string;workspace_id:string|null};

/** Never-attempted rows first, then the least recently attempted, so a failing row cannot starve the rest. */
async function owedRows(db:Database,signal:AbortSignal,scope?:Scope):Promise<Owed[]>{
  let query=db.from('subscriptions').select('id,razorpay_subscription_id,metadata')
    .eq('metadata->>provider_cancel','required');
  if(scope)query=scope.workspace_id
    ?query.eq('workspace_id',scope.workspace_id)
    :query.eq('user_id',scope.user_id).is('workspace_id',null);
  const result=await query
    .order('metadata->>provider_cancel_attempted_at',{ascending:true,nullsFirst:true})
    .order('created_at',{ascending:true})
    .limit(BATCH).abortSignal(signal);
  if(result.error)throw new Error('superseded_lookup_failed');
  return (result.data??[]) as Owed[];
}

/** Compare-and-swap on metadata: false when another worker or webhook changed the row first. */
async function swapMetadata(db:Database,id:string,from:Owed['metadata'],to:Record<string,unknown>){
  const result=await db.from('subscriptions').update({metadata:to}).eq('id',id)
    .eq('metadata',JSON.stringify(from)).select('id').maybeSingle();
  if(result.error)throw new Error('superseded_update_failed');
  return Boolean(result.data);
}

async function cancelAtProvider(providerId:string){
  const ended=async()=>ENDED.includes((await fetchRazorpaySubscription(providerId))?.status);
  if(await ended())return;
  try{await razorpayCancelSubscription(providerId,{atCycleEnd:false});}
  catch(error){
    // It may have ended between the two calls; that is resolved, not a retry.
    if(!await ended())throw error;
  }
}

/** Claims the row, cancels at the provider and clears the flag. Rows leased elsewhere are skipped. */
async function release(db:Database,row:Owed){
  if(Date.parse(String(row.metadata?.provider_cancel_lease_until??''))>Date.now())return;
  const claim={...row.metadata,
    provider_cancel_attempted_at:new Date().toISOString(),
    provider_cancel_lease_until:new Date(Date.now()+LEASE_MS).toISOString()};
  if(!await swapMetadata(db,row.id,row.metadata,claim))return;
  const {provider_cancel_lease_until:_lease,...unleased}=claim as Record<string,unknown>;
  try{
    if(row.razorpay_subscription_id)await cancelAtProvider(row.razorpay_subscription_id);
  }catch(error){
    console.error('provider_cancel_failed',{subscription:row.id,provider_id:row.razorpay_subscription_id,
      error:error instanceof Error?error.message:'unknown'});
    await swapMetadata(db,row.id,claim,unleased);
    throw error;
  }
  const {provider_cancel:_flag,provider_cancel_attempted_at:_attempt,...cleared}=unleased;
  if(!await swapMetadata(db,row.id,claim,cleared))console.warn('provider_cancel_flag_kept',{subscription:row.id});
}

async function releaseAll(db:Database,rows:Owed[]){
  const results=await Promise.allSettled(rows.map(row=>release(db,row)));
  const failed=results.find(result=>result.status==='rejected');
  if(failed)throw failed.reason;
}

/**
 * Stops provider billing for subscriptions replaced in the same scope as this event.
 * Throws on any failure so the webhook is retried; a missed cancellation means double billing.
 */
export async function releaseSupersededSubscriptions(providerSubscriptionId:string){
  const db=createServiceAdmin();
  const deadline=AbortSignal.timeout(25_000);
  const source=await db.from('subscriptions').select('user_id,workspace_id')
    .eq('razorpay_subscription_id',providerSubscriptionId).abortSignal(deadline).maybeSingle();
  if(source.error)throw new Error('subscription_lookup_failed');
  if(!source.data)return;
  await releaseAll(db,await owedRows(db,deadline,source.data as Scope));
}

/** Retries a small batch of owed cancellations across all users and workspaces. */
export async function drainProviderCancellations(){
  const db=createServiceAdmin();
  await releaseAll(db,await owedRows(db,AbortSignal.timeout(10_000)));
}

export function scheduleProviderCancelDrain(){
  after(async()=>{
    try{await drainProviderCancellations();}
    catch(error){console.error('provider_cancel_drain_failed',error instanceof Error?error.message:'unknown');}
  });
}
