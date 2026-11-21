type Configuration=Record<string,string|undefined>;

/** All private service calls use the authenticated Modal endpoint. */
export function serviceBridgeConfiguration(env: Configuration = process.env) {
  const base = env.BANKVERTO_SERVICES_URL?.trim();
  const proxyKey = env.BANKVERTO_SERVICES_MODAL_KEY?.trim();
  const proxySecret = env.BANKVERTO_SERVICES_MODAL_SECRET?.trim();
  const serviceSecret = env.BANKVERTO_SERVICES_SHARED_SECRET?.trim();
  if (!base || !proxyKey || !proxySecret || !serviceSecret) return null;
  try {
    const url = new URL(base);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.modal.run') ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return {
      base: url.origin,
      headers: { Authorization: `Bearer ${serviceSecret}`, 'Modal-Key': proxyKey, 'Modal-Secret': proxySecret },
    };
  } catch {
    return null;
  }
}

/** Technical checkout controls only. This does not attest supplier or legal facts. */
export function liveBillingReadiness(env:Configuration=process.env){
 const value=(key:string)=>(env[key]||'').trim();
 const missing:string[]=[];
 if(value('VERCEL_ENV')!=='production')missing.push('Production deployment');
 if(value('BANKVERTO_LIVE_CHECKOUT_ENABLED')!=='true')missing.push('Live checkout enabled');
 if(!/^rzp_live_[A-Za-z0-9]+$/.test(value('RAZORPAY_KEY_ID')||value('NEXT_PUBLIC_RAZORPAY_KEY_ID')))missing.push('Live Razorpay key');
 if(!value('RAZORPAY_KEY_SECRET'))missing.push('Razorpay server secret');
 if(!value('RAZORPAY_WEBHOOK_SECRET'))missing.push('Webhook signing secret');
 try {
  const endpoint=new URL(value('NEXT_PUBLIC_SUPABASE_URL'));
  if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash||!value('SUPABASE_SERVICE_ROLE_KEY'))throw new Error();
 }catch{missing.push('Supabase billing database');}
 return {ready:missing.length===0,missing};
}
