import Link from 'next/link';
import {LifeBuoy, Mail, ShieldCheck} from 'lucide-react';
import {BrandMark} from '@/app/components/Brand';
import CapsuleButton from './CapsuleButton';
import {FOOTER_COLUMNS} from '@/lib/public-site';
import {SUPPORT_EMAIL_URL} from '@/lib/contact';

/** Soft printed-dot atmosphere: radius varies as a broad wave, deterministic so it renders identically everywhere. */
function GrayHalftone() {
  const dots: string[] = [];
  for (let y = 0; y <= 560; y += 32) for (let x = 0; x <= 2400; x += 32) {
    const wave = (Math.sin(x * 0.004 + y * 0.006) + Math.sin(y * 0.011 - x * 0.002) + 2) / 4;
    const edge = Math.min(1, x / 360, (2400 - x) / 360);
    const r = (3 + 8 * wave) * Math.max(0, edge);
    if (r >= 1) dots.push(`<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}"/>`);
  }
  return <svg className="bv2-footer-dots" viewBox="0 0 2400 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="rgba(7,6,7,0.06)" dangerouslySetInnerHTML={{__html: dots.join('')}} />;
}

export default function PublicFooter() {
  return <footer className="bv2-footer">
    <GrayHalftone />
    <div className="bv2-footer-grid">
      <section className="bv2-close on-dark" aria-label="Create an account">
        <span style={{color: 'var(--color-paper)', width: 48}}><BrandMark /></span>
        <h2>Clean books from raw statements. Zero spreadsheets.</h2>
        <div><CapsuleButton href="/signup">Create Free Account</CapsuleButton></div>
      </section>
      <div className="bv2-right">
        <div className="bv2-discs">
          <a className="bv2-disc" href={SUPPORT_EMAIL_URL} aria-label="Email support"><Mail size={28} aria-hidden="true" /></a>
          <Link className="bv2-disc" href="/contact" aria-label="Contact and help"><LifeBuoy size={28} aria-hidden="true" /></Link>
          <Link className="bv2-disc" href="/security" aria-label="Security and data"><ShieldCheck size={28} aria-hidden="true" /></Link>
        </div>
        <div className="bv2-utility">
          <div className="bv2-cols">{FOOTER_COLUMNS.map(column => <nav key={column.title} aria-label={column.title}>
            <h3>{column.title}</h3>
            <ul>{column.links.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
          </nav>)}</div>
          <p className="bv2-copy">© {new Date().getFullYear()} Formaexlabs. All rights reserved. · Mumbai, India</p>
        </div>
      </div>
    </div>
  </footer>;
}
