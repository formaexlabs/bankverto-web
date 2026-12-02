'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect, useId, useRef, useState} from 'react';
import {AnimatePresence, motion, useMotionValueEvent, useScroll} from 'motion/react';
import {ChevronDown, Menu, X} from 'lucide-react';
import Brand from '@/app/components/Brand';
import CapsuleButton from './CapsuleButton';
import {FEATURE_MENU, PUBLIC_NAV} from '@/lib/public-site';
import {MECHANICAL_EASE, TACTILE_SPRING} from '@/lib/motion';

/** Wide translucent capsule at the top that condenses into a centred cream capsule on scroll. */
export default function PublicHeader() {
  const pathname = usePathname();
  const [condensed, setCondensed] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const {scrollY} = useScroll();
  useMotionValueEvent(scrollY, 'change', value => setCondensed(value > 80));

  useEffect(() => { setOpen(false); setMenu(false); }, [pathname]);
  useEffect(() => {
    if (!open && !menu) return;
    const close = (event: Event) => { if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) { setOpen(false); setMenu(false); } };
    document.addEventListener('keydown', close); document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [open, menu]);

  const featuresActive = pathname === '/personal' || pathname === '/ca';
  return <header className="bv2-header">
    <motion.div ref={root} className="bv2-capsule" data-condensed={condensed} animate={{maxWidth: condensed ? 760 : 1328}} transition={TACTILE_SPRING}>
      <Brand compact={false} />
      <nav className="bv2-nav" aria-label="Main">
        <button type="button" aria-expanded={open} aria-controls={panelId} aria-haspopup="true" onClick={() => setOpen(value => !value)}
          aria-current={featuresActive ? 'page' : undefined}>Features <ChevronDown size={16} aria-hidden="true" /></button>
        {PUBLIC_NAV.map(item => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : undefined}>{item.label}</Link>)}
      </nav>
      <div className="bv2-header-actions">
        <Link href="/login" className="login">Log in</Link>
        <span className="bv2-divider" aria-hidden="true" />
        <CapsuleButton href="/signup">Get Started</CapsuleButton>
        <button type="button" className="bv2-btn bv2-btn-outline bv2-menu-btn" aria-expanded={menu} aria-controls={panelId + 'm'} onClick={() => setMenu(value => !value)}>
          {menu ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}<span className="bv2-visually-hidden">Menu</span>
        </button>
      </div>
      <AnimatePresence>
        {open && <motion.div id={panelId} className="bv2-dropdown" initial={{clipPath: 'inset(0 0 100% 0 round 40px)'}} animate={{clipPath: 'inset(0 0 0% 0 round 40px)'}}
          exit={{clipPath: 'inset(0 0 100% 0 round 40px)'}} transition={{duration: 0.24, ease: MECHANICAL_EASE}}>
          {FEATURE_MENU.map(item => <Link key={item.href} href={item.href} className="bv2-drop-card">
            <span className="bv2-chip" data-tone={item.chipTone === 'violet' ? 'violet' : undefined}>{item.chip}</span>
            <h3>{item.title}</h3><p>{item.summary}</p>
            <ul className="bv2-flow" aria-label={item.title + ' pages'}>{item.flow.map(step => <li key={step}>{step}</li>)}</ul>
          </Link>)}
        </motion.div>}
      </AnimatePresence>
      {menu && <nav id={panelId + 'm'} className="bv2-mobile-panel" aria-label="Mobile">
        {FEATURE_MENU.map(item => <Link key={item.href} href={item.href}>{item.title}</Link>)}
        {PUBLIC_NAV.map(item => <Link key={item.href} href={item.href}>{item.label}</Link>)}
        <Link href="/login">Log in</Link>
      </nav>}
    </motion.div>
  </header>;
}
