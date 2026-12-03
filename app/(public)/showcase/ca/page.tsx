import type {Metadata} from 'next';
import CapsuleButton from '@/components/public/CapsuleButton';
import IsometricArt from '@/components/public/IsometricArt';
import {publicPageMetadata} from '@/lib/seo';

// Served at /ca for signed-out visitors (proxy rewrite); signed-in users get the workspace.
export const metadata:Metadata=publicPageMetadata({
 path:'/ca',
 title:'CA workspace — client statements, review and Tally export | Bankverto',
 description:'A practice workspace for chartered accountants: client records, statement review, invoice matching, ledger mapping and experimental Tally XML export.',
});

const STEPS=[
 ['Add the client','Each client has its own records, so statements never mix.'],
 ['Upload statements','PDF, CSV, Excel and other supported formats, processed in the background.'],
 ['Review and match','Check narrations, match invoices one-to-one and map ledgers.'],
 ['Export','Download CSV or Excel, or generate Tally XML vouchers (experimental).'],
];
const MATRIX=[
 ['Retyping narrations from PDFs','Rows extracted for you to review'],
 ['Spreadsheets per client','One workspace with client-scoped records'],
 ['Matching invoices by eye','Exact one-to-one invoice matching'],
 ['Manual voucher entry','Tally XML Payment/Receipt vouchers, reviewed first'],
];

export default function CaShowcase(){
 return <main className="bv2-main">
  <section className="bv2-split" aria-labelledby="ca-title">
   <IsometricArt scene="relay" tone="violet" label="Isometric illustration of relays turning raw narrations into readable descriptions"/>
   <div className="bv2-open">
    <div>
     <span className="bv2-chip">CA workspace</span>
     <h1 id="ca-title">Client statements, ready for the books.</h1>
     <p className="bv2-lead" style={{marginTop:16}}>Bring client bank statements into one reviewed workflow, from upload to ledger mapping and export.</p>
    </div>
    <div className="bv2-actions"><CapsuleButton href="/signup?family=ca" variant="dark" large>Start free</CapsuleButton><CapsuleButton href="/pricing?family=ca" variant="outline" large>See plans</CapsuleButton></div>
   </div>
  </section>
  <section className="bv2-section" aria-labelledby="ca-steps-title">
   <h2 id="ca-steps-title" className="bv2-h-section bv2-center">From Upload To Export.</h2>
   <ol className="bv2-steps" style={{gridTemplateColumns:'repeat(4,1fr)'}}>
    {STEPS.map(([title,body],index)=><li key={title} className="bv2-step"><span className="n" style={{color:'var(--color-violet)'}}>{String(index+1).padStart(2,'0')}</span><h3>{title}</h3><p>{body}</p></li>)}
   </ol>
  </section>
  <section className="bv2-section" aria-labelledby="ca-matrix-title">
   <h2 id="ca-matrix-title" className="bv2-h-section bv2-center">Manual Work, Replaced.</h2>
   <div className="bv2-matrix" role="table" aria-label="Manual process compared with Bankverto">
    <div className="head" role="row"><span role="columnheader">Manual</span><span role="columnheader">With Bankverto</span></div>
    {MATRIX.map(([manual,bv])=><div className="line" role="row" key={manual}><div role="cell">{manual}</div><div role="cell">{bv}</div></div>)}
   </div>
   <div className="bv2-closer"><h2 className="bv2-h-compact">Try It On One Client.</h2><div className="bv2-actions"><CapsuleButton href="/signup?family=ca" variant="paper" large>Create free account</CapsuleButton></div></div>
  </section>
 </main>;
}
