import Link from "next/link";
export default function Home(){
 return <main className="shell">
  <nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div className="navlinks"><Link href="#how">How it works</Link><Link href="#security">Security</Link><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link><Link className="btn primary" href="/signup">Get started ↗</Link></div></nav>
  <section className="hero">
   <div>
    <div className="eyebrow">Financial data, made reviewable</div>
    <h1>Turn statements into financial clarity.</h1>
    <p>Bankverto converts PDF, CSV and image bank statements into structured transactions, intelligent categorization and review-ready financial data.</p>
    <div style={{display:"flex",gap:10,marginTop:30,flexWrap:"wrap"}}><Link className="btn primary" href="/signup">Start free ↗</Link><Link className="btn" href="/pricing">See what's included</Link></div>
    <div style={{display:"flex",gap:24,marginTop:28,flexWrap:"wrap",font:"500 11px/1.5 var(--mono)",textTransform:"uppercase",letterSpacing:".08em",color:"var(--muted)"}}><span>PDF · CSV · JPG</span><span>Private storage</span><span>5 uploads / month</span></div>
   </div>
   <div className="card" style={{background:"var(--graphite)",color:"#fff",padding:32}}>
    <div className="eyebrow" style={{color:"#92928e"}}>Processing pipeline</div>
    <div style={{fontSize:31,fontWeight:500,letterSpacing:"-.05em",lineHeight:1.05,margin:"16px 0 22px"}}>Extract → validate → understand.</div>
    <div className="grid">
      <div style={{padding:"15px 16px",border:"1px solid #3b3b39",borderRadius:10}}><div className="eyebrow" style={{color:"#8d8d88"}}>01 · Extraction</div><div>Document text and tables become structured data.</div></div>
      <div style={{padding:"15px 16px",border:"1px solid #3b3b39",borderRadius:10}}><div className="eyebrow" style={{color:"#8d8d88"}}>02 · Enrichment</div><div>Merchant names and categories are normalized with reviewable AI assistance.</div></div>
      <div style={{padding:"15px 16px",border:"1px solid #3b3b39",borderRadius:10}}><div className="eyebrow" style={{color:"#8d8d88"}}>03 · Review</div><div>Correct transactions, analyze cash flow and export clean data.</div></div>
    </div>
   </div>
  </section>
  <section id="how" className="grid grid3" style={{padding:"20px 0 90px"}}>
    <div className="card"><div className="eyebrow">01</div><h2>Upload</h2><p className="muted">Drop a statement into a private workspace. Password-protected PDFs can be unlocked before processing.</p></div>
    <div className="card" style={{background:"var(--paper-2)"}}><div className="eyebrow">02</div><h2>Process</h2><p className="muted">OCR, parsing, validation and AI enrichment run as a tracked asynchronous job.</p></div>
    <div className="card"><div className="eyebrow">03</div><h2>Review</h2><p className="muted">Work through uncertain transactions, build merchant memory and export structured records.</p></div>
  </section>
  <section id="security" className="card" style={{background:"var(--graphite)",color:"#fff",marginBottom:24}}>
   <div className="eyebrow" style={{color:"#92928e"}}>Security by design</div><h2 style={{fontSize:40,letterSpacing:"-.05em",margin:"8px 0 10px"}}>Financial data stays in a controlled workflow.</h2>
   <p style={{color:"#aaa",maxWidth:760,lineHeight:1.6}}>Authenticated workspaces, private document storage, scoped access controls and server-side processing keep financial files behind explicit boundaries. AI enrichment is reviewable and does not replace deterministic financial calculations.</p>
  </section>
  <footer className="nav" style={{paddingTop:24,paddingBottom:24}}><span className="muted">© {new Date().getFullYear()} Formaexlabs · Bankverto</span><div className="navlinks"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/pricing">Pricing</Link></div></footer>
 </main>
}