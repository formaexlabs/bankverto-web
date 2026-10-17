import Link from 'next/link';
import {SUPPORT_EMAIL,SUPPORT_EMAIL_URL} from '@/lib/contact';

export default function SupportContact(){return <p>For support, billing, refunds, complaints or a privacy request, email <a href={SUPPORT_EMAIL_URL}>{SUPPORT_EMAIL}</a>. You can email without signing in. Include enough information to identify your request; never send passwords or full account numbers. <Link href="/contact">Contact and follow-up guidance</Link>.</p>}
