type Configuration=Record<string,string|undefined>;

/** Technical checkout controls only. This does not attest supplier or legal facts. */
export function liveBillingReadiness(env:Configuration=process.env){
 const value=(key:string)=>(env[key]||'').trim();
 const missing:string[]=[];
 if(value('VERCEL_ENV')!=='production')missing.push('Production deployment');
 if(value('BANKVERTO_LIVE_CHECKOUT_ENABLED')!=='true')missing.push('Live checkout enabled');
 if(!/^rzp_live_[A-Za-z0-9]+$/.test(value('RAZORPAY_KEY_ID')||value('NEXT_PUBLIC_RAZORPAY_KEY_ID')))missing.push('Live Razorpay key');
 if(!value('RAZORPAY_KEY_SECRET'))missing.push('Razorpay server secret');
 if(!value('RAZORPAY_WEBHOOK_SECRET'))missing.push('Webhook signing secret');
 try{
  const url=new URL(value('PROCESSING_API_URL'));
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('invalid_bridge_url');
 }catch{missing.push('HTTPS billing bridge');}
 if(!value('PROCESSING_SHARED_SECRET'))missing.push('Billing bridge authentication');
 return {ready:missing.length===0,missing};
}
