import {NextResponse} from 'next/server';
import {billingBridge} from '@/lib/billing-bridge';
import {liveBillingReadiness} from '@/lib/billing-readiness';
import {automaticBillingCurrency,suggestedCurrency,type CurrencyCatalog} from '@/lib/currencies';

export async function GET(request:Request) {
 // Vercel overwrites its country header. Never use arbitrary X-Forwarded-For,
 // store raw IPs, or send financial users' IPs to another geolocation service.
 const country=process.env.VERCEL==='1'?request.headers.get('x-vercel-ip-country'):null;
 const suggestion=suggestedCurrency(country);
 const readiness=liveBillingReadiness();
 try {
  const catalog=await billingBridge<CurrencyCatalog>({action:'currency_catalog'});
  return NextResponse.json({catalog,suggestedCurrency:suggestion,currency:automaticBillingCurrency(catalog,suggestion),readiness},{headers:{'Cache-Control':'private, no-store','Vary':'x-vercel-ip-country'}});
 }catch {
  return NextResponse.json({catalog:{plans:{},packs:{}},suggestedCurrency:suggestion,currency:'INR',readiness},{headers:{'Cache-Control':'private, no-store','Vary':'x-vercel-ip-country'}});
 }
}
