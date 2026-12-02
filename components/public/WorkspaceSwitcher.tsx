'use client';
import {useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import CapsuleButton from './CapsuleButton';
import {MECHANICAL_EASE, TACTILE_SPRING} from '@/lib/motion';

const OPTIONS = [
  {
    id: 'personal', name: 'Personal Finance', blurb: 'Understand where your money goes.', href: '/personal', cta: 'Explore Personal Finance',
    story: 'Upload a statement and read every transaction in plain English. Subscriptions surface on their own, and you can stop tracking any of them in one step.',
    header: 'Transactions', rows: [['02 Sep', 'Food order, UPI', '− ₹684'], ['04 Sep', 'Salary credit', '+ ₹62,400'], ['08 Sep', 'Insurance premium, NACH', '− ₹1,940']],
  },
  {
    id: 'ca', name: 'CA Workspace', blurb: 'Close client books faster.', href: '/ca', cta: 'Explore CA Workspace',
    story: 'Bring every client into one workspace. Review exceptions first, check each row against the source statement, then prepare your Tally export.',
    header: 'Needs review', rows: [['14 Jun', 'Payment · Office rent', '− ₹45,000'], ['16 Jun', 'Receipt · Client invoice', '+ ₹1,18,000'], ['19 Jun', 'Flagged · Unknown transfer', '− ₹9,500']],
  },
] as const;

/** Interactive dual-workspace selector: the cream card slides between options while the violet stage cross-slides. */
export default function WorkspaceSwitcher() {
  const [active, setActive] = useState<(typeof OPTIONS)[number]['id']>('personal');
  const current = OPTIONS.find(option => option.id === active) ?? OPTIONS[0];
  return <div className="bv2-switch">
    <div className="bv2-switch-list" role="tablist" aria-label="Workspace">
      {OPTIONS.map(option => <button key={option.id} role="tab" id={'ws-tab-' + option.id} aria-selected={active === option.id} aria-controls="ws-stage" className="bv2-option" onClick={() => setActive(option.id)}>
        {active === option.id && <motion.span layoutId="workspace-selector-bg" className="bg" transition={TACTILE_SPRING} />}
        <h3>{option.name}</h3><p>{option.blurb}</p>
      </button>)}
    </div>
    <div id="ws-stage" role="tabpanel" aria-labelledby={'ws-tab-' + active} className="bv2-stage" style={{overflow: 'hidden'}}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={current.id} style={{display: 'flex', flexDirection: 'column', gap: 24, flex: 1}} initial={{x: 48, opacity: 0}} animate={{x: 0, opacity: 1}} exit={{x: -48, opacity: 0}} transition={{duration: 0.26, ease: MECHANICAL_EASE}}>
          <h3 className="bv2-h-card">{current.name}</h3>
          <p className="story">{current.story}</p>
          <div className="bv2-screen" aria-label={current.name + ' sample screen'}>
            <div className="bar"><span>{current.header}</span><span className="pill">Sample data</span></div>
            {current.rows.map(row => <div className="row" key={row[1]}><span>{row[0]}</span><span>{row[1]}</span><span className="amt">{row[2]}</span></div>)}
          </div>
          <div><CapsuleButton href={current.href} variant="paper">{current.cta}</CapsuleButton></div>
        </motion.div>
      </AnimatePresence>
    </div>
  </div>;
}
