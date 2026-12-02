import CapsuleButton from '@/components/public/CapsuleButton';
import HalftonePoster from '@/components/public/HalftonePoster';
import ProofStrip from '@/components/public/ProofStrip';
import WorkspaceSwitcher from '@/components/public/WorkspaceSwitcher';
import IsometricArt from '@/components/public/IsometricArt';
import {freePlanAllowance,type PublicFreePlan} from '@/lib/public-plan-copy';

const BADGE = <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" fill="#f7f6f2">{Array.from({length: 25}, (_, index) => <circle key={index} cx={6 + (index % 5) * 7} cy={6 + Math.floor(index / 5) * 7} r={index % 6 === 0 ? 3 : 1.8} />)}</svg>;

export default function HomeExperience({personalFree,caFree}:{personalFree:PublicFreePlan|null;caFree:PublicFreePlan|null}){
 const personalAllowance=freePlanAllowance(personalFree);
 const caAllowance=freePlanAllowance(caFree);
 return <main className="bv2-main" data-home-page>
  <HalftonePoster
   headline={<h1 id="poster-title">Bank Statements, Turned Into Clean Books.</h1>}
   support={<>
    <p className="bv2-lead">Upload a statement in PDF, CSV, Excel or a supported bank export. Review every row against the source, then export records you can trust.{personalAllowance?` Free plan: ${personalAllowance}.`:''}</p>
    <div className="bv2-actions"><CapsuleButton href="/signup" large>Get Started Free</CapsuleButton><CapsuleButton href="/ca" variant="outline" large>Explore CA Workspace</CapsuleButton></div>
   </>}
  />
  <section className="bv2-section" aria-labelledby="proof-title" style={{marginTop:160}}>
   <h2 id="proof-title" className="bv2-h-section bv2-center">Built To Be Checked, Not Trusted Blindly.</h2>
   <ProofStrip
    items={[{label:'Statement file types',value:9},{label:'Separate workspaces for individuals and CAs',value:2},{label:'Day recovery window for interrupted uploads',value:7},{label:'Tally export (experimental)',value:'XML'}]}
    marks={['PDF','CSV','XLS','XLSX','OFX','QFX','MT940','XML','JPG','PNG']}
   />
  </section>
  <section className="bv2-section" aria-labelledby="workspace-title">
   <h2 id="workspace-title" className="bv2-h-section bv2-center">One Product. Two Workspaces.</h2>
   <WorkspaceSwitcher/>
  </section>
  <section className="bv2-section" aria-labelledby="mechanism-title">
   <h2 id="mechanism-title" className="bv2-manifesto">Read Everything. Verify Everything.</h2>
   <div className="bv2-pair">
    <article className="bv2-text"><span className="bv2-badge">{BADGE}</span><div><h3 className="bv2-h-compact">Every Row Points Back To The Statement.</h3><p style={{marginTop:16}}>Extracted transactions keep their source evidence. Uncertain rows stay flagged for review instead of being quietly guessed.</p></div></article>
    <IsometricArt scene="conduit" tone="orange" label="Isometric illustration of statement rows flowing through connected blocks"/>
   </div>
   <div className="bv2-pair" data-reverse="true">
    <article className="bv2-text"><span className="bv2-badge">{BADGE}</span><div><h3 className="bv2-h-compact">Plain-English Transactions. No Decoding Required.</h3><p style={{marginTop:16}}>Bank narrations become readable descriptions. Edit one and your change is kept when a statement is processed again.</p></div></article>
    <IsometricArt scene="relay" tone="violet" label="Isometric illustration of relays turning raw narrations into readable descriptions"/>
   </div>
  </section>
  <section className="bv2-section bv2-center" aria-labelledby="start-title">
   <h2 id="start-title" className="bv2-h-section">Start With One Statement.</h2>
   <p className="bv2-lead" style={{margin:'24px auto 32px',maxWidth:560}}>{personalAllowance&&caAllowance?`Free plans include ${personalAllowance} for individuals and ${caAllowance} for CA workspaces.`:'Create a free account and process your first statement.'}</p>
   <div className="bv2-actions" style={{justifyContent:'center'}}><CapsuleButton href="/signup" large>Create Free Account</CapsuleButton><CapsuleButton href="/pricing" variant="outline" large>See Pricing</CapsuleButton></div>
  </section>
 </main>;
}
