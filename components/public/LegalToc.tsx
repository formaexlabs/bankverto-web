'use client';
import {useEffect, useState} from 'react';
import {motion} from 'motion/react';
import {TACTILE_SPRING} from '@/lib/motion';

/** Sticky contents list: an orange dot glides beside whichever section is being read. */
export default function LegalToc({links}: {links: ReadonlyArray<{id: string; label: string}>}) {
  const [active, setActive] = useState(links[0]?.id ?? '');
  useEffect(() => {
    const targets = links.map(link => document.getElementById(link.id)).filter((node): node is HTMLElement => Boolean(node));
    if (!targets.length) return;
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) setActive(visible.target.id);
    }, {rootMargin: '-96px 0px -65% 0px'});
    targets.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [links]);
  return <nav className="bv2-toc" aria-label="On this page">
    {links.map(link => <a key={link.id} href={'#' + link.id} aria-current={active === link.id ? 'true' : undefined}>
      {active === link.id && <motion.span layoutId="legal-toc-active-dot" className="dot" transition={TACTILE_SPRING} />}
      {link.label}
    </a>)}
  </nav>;
}
