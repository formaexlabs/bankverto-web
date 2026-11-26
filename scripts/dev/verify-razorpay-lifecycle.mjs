import {pathToFileURL} from 'node:url';

/** Read-only provider evidence. This never creates, captures or refunds a payment. */
export async function verifyProviderLifecycle({paymentId,amountPaise,mode,env=process.env,fetchImpl=fetch}){
 if(!/^pay_[A-Za-z0-9]+$/.test(paymentId||''))throw Error('A valid payment ID is required.');
 if(!Number.isSafeInteger(amountPaise)||amountPaise<100)throw Error('Expected amount must be integer INR paise, at least 100.');
 if(!['test','live'].includes(mode))throw Error('Explicit test or live mode is required.');
 if(!new RegExp(`^rzp_${mode}_[A-Za-z0-9]+$`).test(env.RAZORPAY_KEY_ID||'')||!env.RAZORPAY_KEY_SECRET?.trim()){
  throw Error('Server credentials must match the requested mode.');
 }
 const get=async path=>{
  const response=await fetchImpl(`https://api.razorpay.com/v1${path}`,{
   method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000),
   headers:{Authorization:`Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`},
  });
  // Do not log provider error bodies: they can contain personal data.
  if(!response.ok)throw Error(`Provider evidence unavailable (HTTP ${response.status}).`);
  try{return await response.json();}catch{throw Error('Provider evidence is not valid JSON.');}
 };
 const payment=await get(`/payments/${paymentId}`);
 if(payment?.id!==paymentId||payment.entity!=='payment'||payment.amount!==amountPaise||payment.currency!=='INR'){
  throw Error('Provider payment does not match the expected ID, amount and currency.');
 }
 const refunds=[];
 let complete=false;
 for(let skip=0;skip<1000;skip+=100){
  const page=await get(`/payments/${paymentId}/refunds?count=100&skip=${skip}`);
  if(page?.entity!=='collection'||!Array.isArray(page.items)||page.items.length>100)throw Error('Invalid refund collection.');
  refunds.push(...page.items);
  if(page.items.length<100){complete=true;break;}
 }
 if(!complete)throw Error('Refund evidence exceeds the verification limit; no pass can be reported.');
 const ids=new Set();
 let processedPaise=0;
 for(const refund of refunds){
  if(!/^rfnd_[A-Za-z0-9]+$/.test(refund?.id||'')||ids.has(refund.id)
   ||refund.entity!=='refund'||refund.payment_id!==paymentId||refund.currency!=='INR'
   ||!Number.isSafeInteger(refund.amount)||refund.amount<=0
   ||!['pending','processed','failed'].includes(refund.status))throw Error('Inconsistent or duplicate refund evidence.');
  ids.add(refund.id);
  if(refund.status==='processed')processedPaise+=refund.amount;
 }
 if(!Number.isSafeInteger(processedPaise)||processedPaise>amountPaise)throw Error('Refund total exceeds the payment.');
 const captureVerified=payment.captured===true&&['captured','refunded'].includes(payment.status);
 const fullRefundVerified=captureVerified&&payment.status==='refunded'&&payment.refund_status==='full'
  &&payment.amount_refunded===amountPaise&&processedPaise===amountPaise
  &&refunds.every(refund=>refund.status!=='pending');
 return {
  mode,scope:'provider payment and refunds only',paymentId,amountPaise,currency:'INR',
  paymentStatus:payment.status,captureVerified,processedRefundPaise:processedPaise,
  refunds:refunds.map(({id,amount,status})=>({id,amountPaise:amount,status})),
  fullRefundVerified,providerLifecycleVerified:captureVerified&&fullRefundVerified,
  applicationReconciliation:'not_checked',settlement:'not_checked',recurringRenewal:'not_checked',
 };
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,paymentId,rawAmount,...extra]=process.argv.slice(2);
 try{
  if(extra.length||!/^\d+$/.test(rawAmount||''))throw Error('Usage: node scripts/dev/verify-razorpay-lifecycle.mjs <test|live> <pay_ID> <expected_INR_paise>');
  const evidence=await verifyProviderLifecycle({mode,paymentId,amountPaise:Number(rawAmount)});
  console.log(JSON.stringify(evidence,null,2));
  if(!evidence.providerLifecycleVerified)process.exitCode=2;
 }catch(error){console.error(error.message);process.exitCode=1;}
}
