'use client';
import {useEffect, useRef, useState} from 'react';
import {animate, useInView, useReducedMotion} from 'motion/react';
import {MECHANICAL_EASE} from '@/lib/motion';

export type Proof = {label: string; value: number | string; suffix?: string};

function Counter({value, suffix = ''}: {value: number | string; suffix?: string}) {
  const ref = useRef<HTMLSpanElement>(null), inView = useInView(ref, {once: true, margin: '0px 0px -10% 0px'}), reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!inView || reduce || typeof value !== 'number') return;
    const controls = animate(0, value, {duration: 0.9, ease: MECHANICAL_EASE, onUpdate: latest => setShown(Math.round(latest))});
    return () => controls.stop();
  }, [inView, reduce, value]);
  return <span ref={ref} className="num">{shown}{suffix}</span>;
}

/** Four joined orange proof cards. Every figure is a fact that the product or policy already states. */
export default function ProofStrip({items, marks}: {items: Proof[]; marks: string[]}) {
  return <div className="bv2-proof-wrap">
    <ul className="bv2-proof" style={{listStyle: 'none', padding: 0, margin: 0}}>
      {items.map(item => <li key={item.label} className="bv2-proof-card"><span className="label">{item.label}</span><Counter value={item.value} suffix={item.suffix} /></li>)}
    </ul>
    <div className="bv2-marks" aria-label="Supported statement types">{marks.map(mark => <span key={mark}>{mark}</span>)}</div>
  </div>;
}
