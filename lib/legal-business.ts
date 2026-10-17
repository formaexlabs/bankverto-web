type Configuration=Record<string,string|undefined>;

/** This sandbox exception cannot certify or enable a production launch. */
export function isolatedBillingTestMode(env:Configuration=process.env){
 return env.BANKVERTO_BILLING_TEST_MODE==='true'
  &&env.VERCEL_ENV==='preview'
  &&env.VERCEL_PROJECT_ID==='prj_QO7ZLdTG4Gt4IuUwOwkp2KKVBUtU'
  &&env.VERCEL_GIT_COMMIT_REF==='codex/razorpay-checkout-completion'
  &&env.NEXT_PUBLIC_SUPABASE_URL==='https://jqxxewugoesmeovcycti.supabase.co'
  &&env.PROCESSING_API_URL==='https://bankverto-processing-test-formaexlabs-projects.vercel.app'
  &&/^rzp_test_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID||'')
  &&Boolean(env.PROCESSING_SHARED_SECRET?.trim());
}

export function paidCheckoutReadiness(env:Configuration=process.env){
 if(env.BANKVERTO_BILLING_TEST_MODE==='true'){
  const ready=isolatedBillingTestMode(env);
  return {ready,missing:ready?[]:['Isolated payment test configuration'],testMode:ready};
 }
 return {...paidLaunchReadiness(env),testMode:false};
}
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** These are public supplier disclosures. Credentials never enter this object. */
export function legalBusiness(env:Configuration=process.env){
 const value=(key:string)=>(env[key]||'').trim();
 return {
  name:value('BANKVERTO_LEGAL_NAME'),address:value('BANKVERTO_LEGAL_ADDRESS'),
  officer:value('BANKVERTO_GRIEVANCE_OFFICER'),email:value('BANKVERTO_GRIEVANCE_EMAIL'),
  phone:value('BANKVERTO_BUSINESS_PHONE'),gstStatus:value('BANKVERTO_GST_STATUS'),gstin:value('BANKVERTO_GSTIN').toUpperCase(),
 };
}
export function legalBusinessReadiness(env:Configuration=process.env){
 const b=legalBusiness(env),missing:string[]=[];
 if(b.name.length<2)missing.push('Legal supplier name');
 if(b.address.length<15)missing.push('Principal business address');
 if(b.officer.length<2)missing.push('Named grievance officer');
 if(!emailPattern.test(b.email))missing.push('Grievance email');
 if(!/^\+?[\d ()-]{8,24}$/.test(b.phone))missing.push('Business contact number');
 if(!['registered','not_registered'].includes(b.gstStatus))missing.push('Confirmed GST registration status');
 if(b.gstStatus==='registered'&&!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(b.gstin))missing.push('Valid supplier GSTIN');
 return {ready:missing.length===0,missing};
}

/** Operator confirmations require documented arrangements; they are not legal certification. */
export function paidLaunchReadiness(env:Configuration=process.env){
 const missing=[...legalBusinessReadiness(env).missing];
 for(const [key,label] of [
  ['BANKVERTO_COMMERCIAL_HOSTING_CONFIRMED','Hosting terms permitting commercial use'],
  ['BANKVERTO_AI_PROCESSING_PERMISSION_CONFIRMED','AI provider permission for production and personal financial information'],
  ['BANKVERTO_SECURITY_OPERATIONS_CONFIRMED','Incident response and required security-log retention arrangements'],
 ])if(env[key]!=='true')missing.push(label);
 return {ready:missing.length===0,missing};
}
