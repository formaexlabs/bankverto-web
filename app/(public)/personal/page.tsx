import type {Metadata} from 'next';
import CapsuleButton from '@/components/public/CapsuleButton';
import IsometricArt from '@/components/public/IsometricArt';
import {publicPageMetadata} from '@/lib/seo';

export const metadata:Metadata=publicPageMetadata({
 path:'/personal',
 title:'Personal workspace — statements, spending and subscriptions | Bankverto',
 description:'Import your own bank statements, review every transaction against the source, and see spending and recurring payments in one place.',
});

const BENEFITS=[
 ['Import what you already have','PDF, CSV, Excel, OFX, QFX, MT940, XML and image statements, including password-protected PDFs.'],
 ['Review against the source','Every extracted row can be checked and corrected before it counts toward any total.'],
 ['Spot recurring payments','Subscriptions are detected from your transactions, and you can dismiss any that are wrong.'],
];
const FLOW=[
 ['Upload','Add a statement file. Processing continues if you close the tab.'],
 ['Review','Check transactions, fix descriptions and categories, and confirm the totals.'],
 ['Accounts','Keep each bank, card or wallet account separate; the number of accounts depends on your plan.'],
 ['Spending','See where money went by category, merchant and month.'],
 ['Subscriptions','Review detected recurring payments and revoke the ones that are not real.'],
 ['Export','Download reviewed records as CSV or Excel when you need them elsewhere.'],
];

export default function PersonalPage(){
 return <main className="bv2-main">
  <section className="bv2-split" aria-labelledby="personal-title">
   <IsometricArt scene="conduit" tone="orange" label="Isometric illustration of statement rows flowing through connected blocks"/>
   <div className="bv2-open">
    <div>
     <span className="bv2-chip">Personal workspace</span>
     <h1 id="personal-title">Your statements, in order.</h1>
     <p className="bv2-lead" style={{marginTop:16}}>Turn the statements your banks send into transactions you have reviewed yourself, then see spending and recurring payments without retyping anything.</p>
    </div>
    <div className="bv2-actions"><CapsuleButton href="/signup" variant="dark" large>Start free</CapsuleButton><CapsuleButton href="/pricing" variant="outline" large>See plans</CapsuleButton></div>
   </div>
  </section>
  <ul className="bv2-benefits" aria-label="Benefits" style={{listStyle:'none',padding:0}}>
   {BENEFITS.map(([title,body])=><li key={title} className="bv2-benefit"><h3>{title}</h3><p>{body}</p></li>)}
  </ul>
  <section className="bv2-section" aria-labelledby="flow-title">
   <h2 id="flow-title" className="bv2-h-section bv2-center">Six Steps, Start To Finish.</h2>
   <ol className="bv2-steps">
    {FLOW.map(([title,body],index)=><li key={title} className="bv2-step"><span className="n">{String(index+1).padStart(2,'0')}</span><h3>{title}</h3><p>{body}</p></li>)}
   </ol>
  </section>
  <section className="bv2-section" aria-label="Get started"><div className="bv2-closer" style={{background:'var(--color-orange)',color:'var(--color-ink)'}}>
   <h2 className="bv2-h-section">Start With One Statement.</h2>
   <div className="bv2-actions"><CapsuleButton href="/signup" variant="dark" large>Create free account</CapsuleButton></div>
  </div></section>
 </main>;
}
