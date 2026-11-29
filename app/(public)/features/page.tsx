import {headers} from 'next/headers';
import Link from 'next/link';
import {
 ArrowRight,ArrowUpRight,BarChart3,BookOpen,Check,ChevronDown,
 ChevronRight,FileCheck2,FileSpreadsheet,FileText,FolderOpen,
 Landmark,MessageCircle,ReceiptText,ScanLine,ShieldCheck,Users,WalletCards
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import Brand from '../../components/Brand';
import BenefitReveal from '../../components/BenefitReveal';
import PublicWorkspacesMenu from '../../components/PublicWorkspacesMenu';
import {PUBLIC_SITE_ORIGIN,publicPageMetadata,safeJsonLd} from '@/lib/seo';
import {statementConversionGuides} from '@/lib/statement-conversion-guides';
import {aiMoneyAssistant,subscriptionTracker} from '@/lib/personal-finance-topics';
import styles from './FeaturesPage.module.css';

export const metadata=publicPageMetadata({
 path:'/features',
 title:'Bankverto Features | Statement Review & Workspaces',
 description:'Review supported bank statement rows against the source. Explore plan-dependent personal finance tools and CA client workflows.',
});

type Feature={title:string;body:string;Icon:LucideIcon;href?:string;id?:string};
const personalFeatures:Feature[]=[
 {title:'Spending by account and period',body:'Review categorised transactions in an individual-account or combined view. Keep currencies and date ranges in context.',Icon:BarChart3},
 {title:'Monthly budgets',body:'Set limits and compare them with categorised statement activity. Confirmed transfers and card repayments are treated separately from spending; linked refunds reduce it.',Icon:WalletCards,id:'budgets'},
 {title:'Subscription and Recurring Payment Tracker',body:'Eligible Personal Finance plans include a review of recurring statement activity. Check the source transactions; this does not cancel a subscription or move money.',Icon:ReceiptText,href:subscriptionTracker.path},
 {title:'Money Assistant',body:'Eligible plans can ask questions about imported transaction history. Check important figures against your reviewed records.',Icon:MessageCircle,href:aiMoneyAssistant.path},
 {title:'Savings Goals and Annual Expenses',body:'Enter saved amounts and goal targets yourself to track a goal or annual bill. Bankverto records the plan; it does not move money or verify a balance.',Icon:Landmark},
 {title:'Longer-range analysis and reports',body:'Explore cash-flow summaries and financial reports on plans that include them. Results depend on the accounts, dates and records in your workspace.',Icon:Landmark},
];
const practiceFeatures:Feature[]=[
 {title:'Client-scoped statement records',body:'Keep each client’s statements, periods and review work in the right CA workspace and client context.',Icon:FolderOpen},
 {title:'Bank Reconciliation and Exception Review',body:'Review statement exceptions and record manual reconciliation decisions. A status change does not verify an invoice or external payment.',Icon:ScanLine},
 {title:'Invoice matching and practice reports',body:'Review invoice matches and practice reports where the CA plan includes those tools. A match is a review aid, not an automatic payment confirmation.',Icon:ReceiptText},
 {title:'Chart of Accounts Mapping',body:'Choose the ledger for each transaction category. Client mappings can override practice defaults; review mappings before export.',Icon:BookOpen},
 {title:'CA Team Access and Client Portal',body:'Workspace membership and client scope govern access. The client portal requires a CA Practice plan or higher.',Icon:Users},
 {title:'Audit Trail and Review History',body:'Inspect recorded practice activity where your role permits. The audit trail records events; it does not certify the underlying transaction.',Icon:FileCheck2},
 {title:'Tally XML export',body:'Eligible CA plans include INR Payment and Receipt voucher exports after ledger mapping. Review the source and import result; no direct Tally connection is implied.',Icon:BookOpen,href:'/features/bank-statement-to-tally-xml'},
];
const questions=[
 {question:'Which files can I use?',answer:'Use supported bank-statement PDFs, readable images, spreadsheets and selected native bank exports. Layouts vary, so keep the complete original and check every important value. Bankverto is designed for bank statements, not arbitrary documents.'},
 {question:'Does Bankverto connect directly to my bank?',answer:'No. Start with a statement file from your bank. The product does not advertise direct bank feeds or removed third-party integrations.'},
 {question:'Are every feature and export included on every plan?',answer:'No. Upload allowances, history, JSON, recurring-payment tools, reports, client tools and accounting exports depend on the workspace and plan. Compare the current catalog before relying on a specific option.'},
 {question:'Does a Tally XML export file or certify my accounts?',answer:'No. Eligible CA plans can prepare INR Payment and Receipt vouchers after ledger mapping. Review the source, mapping and import result; Bankverto does not certify records or file tax returns.'},
];
function DetailRow({item,index}:{item:Feature;index:number}){
 const Icon=item.Icon;
 return <article id={item.id} className={styles.featureRow}><span className={styles.featureIndex}>0{index+1}</span><span className={styles.featureIcon}><Icon size={20} strokeWidth={1.6} aria-hidden="true"/></span><div className={styles.featureCopy}><h3>{item.href?<Link href={item.href}>{item.title}<ArrowUpRight size={15} aria-hidden="true"/></Link>:item.title}</h3><p>{item.body}</p></div></article>;
}
function SourceToRecord(){
 return <div className={styles.storyboard} role="group" aria-label="Synthetic example comparing an original bank statement row with a structured record" data-nosnippet>
  <div className={styles.storyboardTop}><strong>FROM SOURCE TO RECORD</strong><span>SYNTHETIC EXAMPLE · NO FILE PROCESSED</span></div>
  <div className={styles.proofGrid}>
   <div className={styles.proofPane}>
    <span className={styles.proofLabel}><FileText size={16} strokeWidth={1.5} aria-hidden="true"/>ORIGINAL STATEMENT · EXCERPT</span>
    <strong className={styles.proofBank}>Bank statement</strong>
    <span className={styles.proofMeta}>Illustrative row · 02 Nov</span>
    <div className={styles.proofSourceRow}><code>SALARY CREDIT / REF 0172026 / IMPS</code><strong>+ ₹42,000.00</strong></div>
   </div>
   <span className={styles.proofArrow} aria-hidden="true"><ArrowRight size={20} strokeWidth={1.6}/></span>
   <div className={styles.proofPane}>
    <span className={styles.proofLabel}><FileSpreadsheet size={16} strokeWidth={1.5} aria-hidden="true"/>REVIEWABLE RECORD</span>
    <dl className={styles.proofFields}>
     <div><dt>Date</dt><dd>02 Nov</dd></div>
     <div><dt>Description</dt><dd>Salary credit</dd></div>
     <div><dt>Amount</dt><dd>+ ₹42,000.00</dd></div>
     <div><dt>Source narration</dt><dd>Available to check</dd></div>
    </dl>
   </div>
  </div>
  <div className={styles.storyboardBottom}><Check size={15} aria-hidden="true"/><span>Illustration only. The original narration remains available when reviewing transactions.</span></div>
 </div>;
}
export default async function FeaturesPage(){
 const nonce=(await headers()).get('x-nonce')||undefined;
 const url=PUBLIC_SITE_ORIGIN+'/features';
 const schema={'@context':'https://schema.org','@graph':[
  {'@type':'WebPage','@id':url+'#webpage',url,name:'Bankverto features',description:'Explore Bankverto statement conversion, personal money tools and CA client workflows.',isPartOf:{'@id':PUBLIC_SITE_ORIGIN+'/#website'},about:{'@id':PUBLIC_SITE_ORIGIN+'/#application'},breadcrumb:{'@id':url+'#breadcrumb'}},
  {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[
   {'@type':'ListItem',position:1,name:'Bankverto',item:PUBLIC_SITE_ORIGIN+'/'},
   {'@type':'ListItem',position:2,name:'Features',item:url},
  ]},
 ]};
 return <main className={styles.page} data-features-page>
  <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
  <header className={styles.header}><div className={styles.headerInner}>
   <Brand/>
   <nav className={styles.topNav} aria-label="Product navigation"><Link href="/features" aria-current="page">Features</Link><PublicWorkspacesMenu/><Link href="/pricing">Pricing</Link></nav>
   <div className={styles.headerActions}><Link href="/login" className={styles.signIn}>Sign in</Link><Link href="/upload" className={styles.headerCta}>Upload a statement <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
  </div></header>
  <div className={styles.wrap}>
   <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">Features</span></nav>
   <section className={styles.hero} aria-labelledby="features-heading">
    <div className={styles.heroCopy}><p className={styles.eyebrow}><span/> BANK STATEMENTS · PERSONAL FINANCE · CA PRACTICE</p>
     <h1 id="features-heading">Make statement data easier to use—and <em>easier to check.</em></h1>
     <p className={styles.heroIntro}>Start with a supported bank statement. Review the extracted rows against the source, then use the records in the workspace that fits your work.</p>
     <div className={styles.heroActions}><Link href="/upload" className={styles.primaryCta}>Upload a statement <ArrowUpRight size={18} aria-hidden="true"/></Link><a href="#workflows" className={styles.secondaryCta}>See how it works <ArrowRight size={17} aria-hidden="true"/></a></div>
     <p className={styles.heroNote}>Sign-in is required for full conversion. Formats, allowances and workspace tools depend on your plan.</p>
    </div>
    <div className={styles.heroVisual}><SourceToRecord/></div>
   </section>
   <nav id="workflows" className={styles.sectionNav} aria-label="Explore Bankverto features">
    <a href="#convert"><span>01</span><strong>Statement workflow</strong><ArrowUpRight size={15} aria-hidden="true"/></a>
    <a href="#personal"><span>02</span><strong>Your finances</strong><ArrowUpRight size={15} aria-hidden="true"/></a>
    <a href="#clients"><span>03</span><strong>Client work</strong><ArrowUpRight size={15} aria-hidden="true"/></a>
   </nav>
   <section id="convert" className={styles.section} aria-labelledby="convert-heading">
    <div className={styles.sectionLead}><div><p className={styles.eyebrow}>01 / STATEMENT WORKFLOW</p><h2 id="convert-heading">Bring in the source. <em>Review before you rely.</em></h2></div><p>Bankverto structures supported statement data; it does not make review optional. Keep the original open as you check the details that matter.</p></div>
    <div className={styles.threeSteps}>
     <article id="photos-and-scans"><span className={styles.stepNumber}>01</span><h3>Choose a supported statement</h3><p>Use a complete bank PDF, readable image, spreadsheet or supported bank export. Password-protected PDFs follow the upload prompt.</p></article>
     <article><span className={styles.stepNumber}>02</span><h3>Check the extracted rows</h3><p>Compare dates, amounts, direction and descriptions with the source. Original bank narration stays available; fix unclear rows before using them.</p></article>
     <article id="save-as-spreadsheet"><span className={styles.stepNumber}>03</span><h3>Export what your plan allows</h3><p>Download reviewed records in an available format. Excel and CSV suit many workflows; JSON and accounting exports are plan-dependent.</p></article>
    </div>
    <div id="other-file-formats" className={styles.formatBand} aria-label="Available export formats vary by plan"><div><FileSpreadsheet size={19} aria-hidden="true"/><span><strong>Excel and CSV</strong><small>For spreadsheets and compatible imports</small></span></div><div><FileCheck2 size={19} aria-hidden="true"/><span><strong>JSON</strong><small>Available on eligible plans</small></span></div><div><BookOpen size={19} aria-hidden="true"/><span><strong>Tally XML</strong><small>CA Workspace · eligible plans · INR vouchers</small></span></div></div>
 <nav className={styles.guideGrid} aria-label="Statement conversion guides">
     {statementConversionGuides.map(guide=><article className={styles.guideCard} key={guide.path}><h3><Link href={guide.path}>{guide.title}<ArrowUpRight size={17} aria-hidden="true"/></Link></h3><p>{guide.description}</p></article>)}
    </nav>
    <div className={styles.sectionFoot}><p><FileCheck2 size={18} aria-hidden="true"/><span>Full statement conversion requires sign-in. Keep the source nearby and check important values before using an export.</span></p><Link href="/" className={styles.sectionLink}>Open the statement converter <ArrowRight size={17} aria-hidden="true"/></Link></div>
   </section>
   <section id="personal" className={styles.workspaceSection+' '+styles.personalSection} aria-labelledby="personal-heading">
    <div className={styles.sectionLead}><div><p className={styles.eyebrow}>02 / PERSONAL FINANCE</p><BenefitReveal id="personal-heading" text="Understand your spending. Choose a plan for what comes next." tone="paper"/></div><p>Use reviewed statements to explore spending, accounts and budgets. Eligible plans add recurring-payment tracking, Money Assistant history, and longer-range reporting.</p></div>
    <div className={styles.featuresGrid}>{personalFeatures.map((item,index)=><DetailRow item={item} index={index} key={item.title}/>)}</div>
    <div className={styles.sectionFoot}><p><WalletCards size={18} aria-hidden="true"/><span>Plan eligibility, account limits and available history can vary. Compare the current Personal Finance plans before you choose.</span></p><Link href="/personal-finance" className={styles.sectionLink}>Explore Personal Finance <ArrowRight size={17} aria-hidden="true"/></Link></div>
   </section>
   <section id="clients" className={styles.workspaceSection} aria-labelledby="clients-heading">
    <div className={styles.sectionLead}><div><p className={styles.eyebrow}>03 / CA WORKSPACE</p><h2 id="clients-heading">Keep each client in context. <em>Prepare records with evidence.</em></h2></div><p>For chartered accountants and practices handling client bank statements. Workspace roles and client scope remain in force; review each result before accounting use.</p></div>
    <div className={styles.featuresGrid}>{practiceFeatures.map((item,index)=><DetailRow item={item} index={index} key={item.title}/>)}</div>
    <div className={styles.sectionFoot}><p><ShieldCheck size={18} aria-hidden="true"/><span>Bankverto organises and prepares records; it does not certify statements, automatically file returns or replace professional judgement.</span></p><Link href="/accountant-workspace" className={styles.sectionLink}>Explore the CA Workspace <ArrowRight size={17} aria-hidden="true"/></Link></div>
   </section>
   <section className={styles.faq} aria-labelledby="faq-heading">
    <div><p className={styles.eyebrow}>GOOD TO KNOW</p><h2 id="faq-heading">The important details, upfront.</h2><p>Know what the product does—and where you still need to check.</p></div>
    <div className={styles.faqList}>{questions.map(item=><details key={item.question}><summary>{item.question}<ChevronDown size={19} aria-hidden="true"/></summary><p>{item.answer}</p></details>)}</div>
   </section>
   <section className={styles.bottomCta}><div><p className={styles.eyebrow}>START WITH YOUR SOURCE</p><h2>Bring the statement you already have.</h2><p>Choose the right workspace, review the source and confirm which exports your plan includes.</p></div><div><Link href="/upload" className={styles.primaryCta}>Upload a statement <ArrowUpRight size={18} aria-hidden="true"/></Link><Link href="/pricing" className={styles.pricingLink}>Compare plans <ArrowRight size={16} aria-hidden="true"/></Link></div></section>
  </div>
 </main>;
}
