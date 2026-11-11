type Configuration=Record<string,string|undefined>;

/** Keep the existing bridge available until a complete Modal configuration is set. */
export function serviceBridgeConfiguration(env:Configuration=process.env){
 const modalUrl=env.BANKVERTO_SERVICES_URL?.trim();
 const modalKey=env.BANKVERTO_SERVICES_MODAL_KEY?.trim();
 const modalSecret=env.BANKVERTO_SERVICES_MODAL_SECRET?.trim();
 const serviceSecret=env.BANKVERTO_SERVICES_SHARED_SECRET?.trim();
 const useModal=[modalUrl,modalKey,modalSecret,serviceSecret].some(Boolean);
 const base=useModal?modalUrl:env.PROCESSING_API_URL?.trim();
 const secret=useModal?serviceSecret:env.PROCESSING_SHARED_SECRET?.trim();
 if(!base||!secret||(useModal&&(!modalKey||!modalSecret)))return null;
 try{
  const url=new URL(base);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return null;
  if(useModal&&(url.pathname!=='/'||!url.hostname.endsWith('.modal.run')))return null;
  const headers:Record<string,string>={Authorization:`Bearer ${secret}`};
  if(useModal&&modalKey&&modalSecret){
   headers['Modal-Key']=modalKey;
   headers['Modal-Secret']=modalSecret;
  }
  return {base:url.href.replace(/\/+$/,''),headers};
 }catch{return null}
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
 if(!serviceBridgeConfiguration(env))missing.push('Authenticated HTTPS billing bridge');
 return {ready:missing.length===0,missing};
}
