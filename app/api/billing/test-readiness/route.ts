import {NextResponse} from 'next/server';
import {isolatedBillingTestMode} from '@/lib/legal-business';
import {razorpayReadinessStatus} from '@/lib/razorpay';
import {billingBridgeConfigured} from '@/lib/billing-bridge';

export async function GET(){
 if(!isolatedBillingTestMode())return NextResponse.json({error:'Not found'},{status:404});
 const provider=await razorpayReadinessStatus();
 return NextResponse.json({
  testMode:true,keyMode:provider.mode,apiConfigured:provider.apiConfigured,
  webhookConfigured:provider.webhookConfigured,providerReachable:provider.providerReachable,
  bridgeConfigured:billingBridgeConfigured(),
 },{headers:{'Cache-Control':'no-store'}});
}
