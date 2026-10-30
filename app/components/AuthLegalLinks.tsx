import Link from 'next/link';

// Consent text already links Terms and Privacy on the signup form. Confirmation
// replaces that form, so restore the complete legal row there.
export default function AuthLegalLinks({consentLinksVisible=false}:{consentLinksVisible?:boolean}){
 return <footer className="auth-legal">{!consentLinksVisible&&<><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></>}<Link href="/cookies">Cookies</Link></footer>;
}
