import {legalBusiness,legalBusinessReadiness} from '@/lib/legal-business';
import {BUSINESS_NAME,BUSINESS_EMAIL,BUSINESS_EMAIL_URL,SUPPORT_EMAIL,SUPPORT_EMAIL_URL} from '@/lib/contact';
export default function BusinessDisclosure(){
 const b=legalBusiness(),ready=legalBusinessReadiness().ready;
 return <section aria-labelledby="business-disclosure"><h2 id="business-disclosure">Business and grievance contact</h2>
  <p><strong>Trading name:</strong> {BUSINESS_NAME}. <strong>Product:</strong> Bankverto.</p>
  <p><strong>Business enquiries:</strong> <a href={BUSINESS_EMAIL_URL}>{BUSINESS_EMAIL}</a></p>
  {b.name&&<p><strong>Legally responsible supplier:</strong> {b.name}</p>}{b.address&&<p><strong>Principal business address:</strong> {b.address}</p>}
  {b.officer&&<p><strong>Grievance officer:</strong> {b.officer}</p>}
  <p><strong>Grievances and privacy requests:</strong> <a href={b.email?`mailto:${b.email}`:SUPPORT_EMAIL_URL}>{b.email||SUPPORT_EMAIL}</a>{b.phone&&<> · {b.phone}</>}</p>
  {b.gstStatus==='registered'&&b.gstin&&<p><strong>Supplier GSTIN:</strong> {b.gstin}</p>}
  {!ready&&<p>Paid services remain unavailable while required business disclosures and production arrangements are pending.</p>}
 </section>;
}
