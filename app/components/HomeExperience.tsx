"use client";

import {useLayoutEffect,useRef} from "react";
import Link from "next/link";
import {gsap} from "gsap";
import {ScrollTrigger} from "gsap/ScrollTrigger";
import Brand from "./Brand";

gsap.registerPlugin(ScrollTrigger);

const rows=[
  ["02 Sep","UPI · Swiggy","Food & dining","− ₹684.00"],
  ["04 Sep","ACH · Salary credit","Income","+ ₹62,400.00"],
  ["08 Sep","NACH · HDFC ERGO","Insurance","− ₹1,940.00"],
  ["11 Sep","UPI · Mumbai Metro","Transport","− ₹120.00"],
];

export default function HomeExperience(){
  const root=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    if(!root.current)return;
    const media=gsap.matchMedia();
    media.add({motion:"(prefers-reduced-motion: no-preference)",wide:"(min-width:921px)"},context=>{
      if(!context.conditions?.motion)return;
      gsap.from("[data-hero-line]",{y:24,opacity:0,duration:.65,stagger:.07,ease:"power3.out"});
      gsap.from("[data-artifact]",{y:16,opacity:0,scale:.98,duration:.6,stagger:.08,delay:.15,ease:"power3.out"});
      if(context.conditions.wide){
        gsap.to("[data-statement]",{yPercent:-6,scrollTrigger:{trigger:"[data-story]",start:"top bottom",end:"bottom top",scrub:.8}});
        gsap.from("[data-flow-row]",{x:18,opacity:.5,stagger:.08,scrollTrigger:{trigger:"[data-story]",start:"top 68%",end:"center 48%",scrub:.7}});
      }
    },root);
    return()=>media.revert();
  },[]);
  return <main ref={root} className="marketing-shell">
    <header className="marketing-nav">
      <Brand />
      <nav className="marketing-links" aria-label="Main navigation"><a href="#workflow">Workflow</a><a href="#built-for">Built for</a><a href="#security">Security</a><Link href="/pricing">Pricing</Link></nav>
      <details className="marketing-more"><summary>Explore</summary><nav aria-label="Mobile main navigation"><a href="#workflow">Workflow</a><a href="#built-for">Built for</a><a href="#security">Security</a><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link></nav></details>
      <div className="marketing-actions"><Link className="text-link" href="/login">Sign in</Link><Link className="btn primary" href="/signup"><span>Start free</span><i aria-hidden="true">↗</i></Link></div>
    </header>

    <section className="home-hero">
      <div className="hero-copy">
        <p className="hero-kicker"><span aria-hidden="true"/> Statement intelligence / Bankverto</p>
        <h1><span data-hero-line>Source files</span><span data-hero-line>into <em>records.</em></span></h1>
        <p data-hero-line className="hero-lede">Turn statements and financial documents into transactions you can inspect, correct and export—while keeping every result connected to its source evidence.</p>
        <div data-hero-line className="hero-actions"><Link className="btn primary large" href="/signup"><span>Start converting</span><i aria-hidden="true">↗</i></Link><a className="btn quiet large" href="#workflow">Explore the workflow</a></div>
        <p className="hero-footnote">PERSONAL FINANCE <span aria-hidden="true">/</span> CA PRACTICES <span aria-hidden="true">/</span> FIVE FREE UPLOADS EACH MONTH</p>
      </div>
      <div className="hero-artifacts" aria-label="Illustrative preview of Bankverto transaction processing">
        <div className="statement-sheet" data-artifact data-statement>
          <div className="statement-head"><Brand compact/><div><b>Current account</b><small>August—September 2026</small></div><span>••• 4821</span></div>
          <div className="statement-rule"/>
          {["Opening balance","NEFT transfer","UPI merchant","NACH mandate","Closing balance"].map((label,index)=><div className="statement-line" key={label}><span>{label}</span><i style={{width:`${78-index*7}%`}}/><b>{["84,291","12,500","684","1,940","94,047"][index]}</b></div>)}
        </div>
        <div className="transaction-artifact" data-artifact>
          <div className="artifact-title"><div><small>Illustrative ledger preview</small><b>27 transactions</b></div><span className="status ok">Ready</span></div>
          {rows.slice(0,3).map(r=><div className="mini-transaction" key={r[1]}><span>{r[1]}</span><small>{r[2]}</small><b className={r[3].startsWith("+")?"credit":""}>{r[3]}</b></div>)}
        </div>
      </div>
    </section>

    <section className="trust-strip" aria-label="Product capabilities"><span>PDF · CSV · JPG · PNG</span><span>Private workspace storage</span><span>Password-protected PDFs</span><span>Reviewable accounting exports</span></section>

    <section id="workflow" className="workflow-section" data-story>
      <div className="workflow-intro"><p>Your source document, connected to every transaction.</p><h2>One controlled path from source document to clean financial data.</h2></div>
      <div className="workflow-frame">
        <div className="workflow-sidebar"><span>Example source</span><strong>Statement_Sept.pdf</strong><dl><div><dt>Pages</dt><dd>12</dd></div><div><dt>Transactions</dt><dd>247</dd></div><div><dt>Needs review</dt><dd>6</dd></div></dl></div>
        <div className="workflow-ledger"><div className="ledger-head"><span>Date</span><span>Merchant</span><span>Category</span><span>Amount</span></div>{rows.map((r,i)=><div className="ledger-row" data-flow-row key={r[1]}><span>{r[0]}</span><strong>{r[1]}</strong><span>{r[2]}</span><b className={i===1?"credit":""}>{r[3]}</b></div>)}</div>
      </div>
    </section>

    <section id="built-for" className="audience-section">
      <article className="audience-panel personal"><div><p>Personal finance</p><h2>Understand the movement, not just the balance.</h2></div><ul><li>Clean merchant names</li><li>Consistent categories</li><li>Cash-flow analytics</li><li>Money Assistant</li></ul><Link href="/signup">Open a personal workspace <span>↗</span></Link></article>
      <article className="audience-panel practice"><div><p>CA practices</p><h2>Review client records with a proper audit trail.</h2></div><ul><li>Client-scoped documents</li><li>Review queues and rules</li><li>Reconciliation workflows</li><li>CSV, Excel and JSON exports</li></ul><Link href="/signup">Set up a CA workspace <span>↗</span></Link></article>
    </section>

    <section id="security" className="security-section"><div className="security-proof" aria-label="How your data stays organized"><span className="eyebrow">Built with boundaries</span><div><span>01</span><strong>Private source files</strong><small>Statements belong to your workspace.</small></div><div><span>02</span><strong>Scoped client access</strong><small>Practice records stay with the right client.</small></div><div><span>03</span><strong>Reviewable results</strong><small>Inspect and correct every transaction.</small></div></div><div><p>Security is part of the workflow</p><h2>Private files. Scoped access. Reviewable output.</h2><p>Authentication, workspace boundaries and private document storage protect the source. Deterministic calculations stay separate from AI enrichment, so you can review extracted transactions against their source.</p><Link className="text-link arrow" href="/privacy">Read how data is handled</Link></div></section>

    <section className="final-cta"><p>Start with five free uploads each month.</p><h2>Make your next statement usable.</h2><Link className="btn inverse large" href="/signup"><span>Start with Bankverto</span><i aria-hidden="true">↗</i></Link></section>
    <footer className="site-footer"><div className="footer-feature"><div><span className="eyebrow">Bankverto / Formaexlabs</span><h2>Clearer numbers start here.</h2><p>Turn your statements into something you can actually work with.</p></div><Link className="btn primary large" href="/signup">Create your account <span aria-hidden="true">↗</span></Link></div><div className="footer-bottom"><Brand/><nav aria-label="Footer"><Link href="/pricing">Pricing</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/cookies">Cookies</Link></nav><small>© {new Date().getFullYear()} Formaexlabs</small></div></footer>
  </main>;
}

