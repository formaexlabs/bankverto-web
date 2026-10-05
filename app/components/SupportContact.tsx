import {SUPPORT_EMAIL,SUPPORT_EMAIL_URL} from '@/lib/contact';

export default function SupportContact(){return <p>For product support or a privacy request, email <a href={SUPPORT_EMAIL_URL}>{SUPPORT_EMAIL}</a>. Include enough information to identify your request; never send passwords or full account numbers.</p>}
