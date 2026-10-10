type Configuration=Record<string,string|undefined>;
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
