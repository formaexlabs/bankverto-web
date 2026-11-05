import {headers} from 'next/headers';
import Link from 'next/link';
import {
 ArrowRight, ArrowUpRight, BarChart3, BookOpen, Building2, Check,
 CheckCircle2, ChevronDown, CreditCard, Download, FileCheck2, FileSpreadsheet,
 FileText, FileUp, FolderOpen, Landmark, ListChecks, ScanLine, ShieldCheck,
 Users, WalletCards
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import Brand from './Brand';
import PublicWorkspacesMenu from './PublicWorkspacesMenu';
import {PUBLIC_SITE_ORIGIN,safeJsonLd} from '@/lib/seo';
import type {PublicProductPage} from '@/lib/public-product-pages';
import styles from './FeatureLanding.module.css';

export type FeatureLandingKind='converter'|'personal'|'ca';

type Detail={title:string;body:string;Icon:LucideIcon};
type LandingCopy={
 label:string;title:string;accent:string;primary:string;primaryHref:string;
 note:string;chips:{label:string;Icon:LucideIcon}[];
 featuresTitle:string;featuresIntro:string;features:Detail[];
 stepsTitle:string;steps:Detail[];
 focusLabel:string;focusTitle:string;focusBody:string;
 finalTitle:string;finalBody:string;questions:string[];
};
const content:Record<FeatureLandingKind,LandingCopy>={
 converter:{
  label:'BANK STATEMENT CONVERTER',
  title:'From bank statement to',
  accent:'working spreadsheet.',
  primary:'Convert a statement',primaryHref:'/upload',
  note:'Sign-in required · Export formats depend on your plan',
  chips:[{label:'PDF & scanned statements',Icon:FileText},{label:'Original narration retained',Icon:FileCheck2},{label:'Excel · CSV · JSON*',Icon:Download}],
  featuresTitle:'More than a file conversion.',
  featuresIntro:'A proper review step belongs between importing a statement and relying on its numbers.',
  features:[
   {title:'Bring in bank records',body:'Start with a supported PDF, image, spreadsheet or native bank export—not an arbitrary document.',Icon:FileUp},
   {title:'Check each transaction',body:'Review dates, debit and credit direction, amounts, names and original bank narration before exporting.',Icon:ScanLine},
   {title:'Take the records further',body:'Download Excel or CSV, and JSON where included in your plan, for your own spreadsheet or accounting workflow.',Icon:FileSpreadsheet},
  ],
  stepsTitle:'A clear path from upload to export.',
  steps:[
   {title:'Upload',body:'Choose your statement and workspace.',Icon:FileUp},
   {title:'Review',body:'Check the extracted rows against the original.',Icon:ListChecks},
   {title:'Export',body:'Download your reviewed data in an eligible format.',Icon:Download},
  ],
  focusLabel:'SOURCE-AWARE CONVERSION',
  focusTitle:'The original details stay in the picture.',
  focusBody:'A cleaned description helps you work faster. Keeping the original narration available helps you verify what the bank actually recorded.',
  finalTitle:'Give that statement a useful next step.',
  finalBody:'Upload your bank statement, review the rows and take your records into the tools you already use.',
  questions:['Which files can I convert?','What is the difference between Excel, CSV and JSON?','Can I use it for personal and client records?'],
 },
 personal:{
  label:'PERSONAL FINANCE WORKSPACE',
  title:'See the story behind',
  accent:'your spending.',
  primary:'Create personal workspace',primaryHref:'/signup',
  note:'Start with your own statements · Plan limits apply',
  chips:[{label:'Account-level insights',Icon:BarChart3},{label:'Budget tracking',Icon:WalletCards},{label:'Dated net worth planning',Icon:Landmark}],
  featuresTitle:'One place for your everyday money.',
  featuresIntro:'Work from the statements you have reviewed, with each financial account and source currency kept in context.',
  features:[
   {title:'Know where it went',body:'Review categorised expenses and switch between individual-account and combined analytics.',Icon:BarChart3},
   {title:'Give spending a plan',body:'Create monthly budgets and compare them with categorised statement spending, with transfer and refund handling.',Icon:WalletCards},
   {title:'Track the bigger picture',body:'Record dated snapshots of your assets and liabilities for manual net worth planning.',Icon:Landmark},
  ],
  stepsTitle:'From transactions to better visibility.',
  steps:[
   {title:'Add statements',body:'Bring bank activity into your personal workspace.',Icon:FileUp},
   {title:'Understand activity',body:'Review categories, accounts and date ranges.',Icon:BarChart3},
   {title:'Plan ahead',body:'Set budgets and maintain net worth snapshots.',Icon:WalletCards},
  ],
  focusLabel:'ACCOUNT-LEVEL CONTEXT',
  focusTitle:'Your numbers should have a source.',
  focusBody:'Look at one financial account or a consolidated view. Keep currencies separate where appropriate and check categories against the underlying transactions.',
  finalTitle:'Make your financial records work for you.',
  finalBody:'Start with your statements. Build a clearer view of spending, budgets and the balances you choose to track.',
  questions:['How do expense insights work?','How are budgets calculated?','Does net worth tracking update itself?'],
 },
 ca:{
  label:'CA & BOOKKEEPER WORKSPACE',
  title:'Client statement work,',
  accent:'without the scattered files.',
  primary:'Set up a CA workspace',primaryHref:'/signup?next=%2Fworkspaces%2Fnew',
  note:'Built for client work · Workspace plans and limits apply',
  chips:[{label:'Client-scoped records',Icon:Users},{label:'Source-level review',Icon:ScanLine},{label:'Accounting-ready exports',Icon:BookOpen}],
  featuresTitle:'A deliberate place for every client.',
  featuresIntro:"From statement intake to review and handoff, keep each client's bank records inside the right practice context.",
  features:[
   {title:'Separate each client',body:'Choose the right client before uploading, and keep their statement periods and records together.',Icon:FolderOpen},
   {title:'Review with evidence',body:'Check uncertain amounts, dates and transaction descriptions against original bank narration.',Icon:ScanLine},
   {title:'Prepare the handoff',body:'Export reviewed transactions using the formats available in your CA plan and verify import mapping.',Icon:BookOpen},
  ],
  stepsTitle:'A simpler sequence for serious records.',
  steps:[
   {title:'Select a client',body:'Keep each statement with its intended client.',Icon:Users},
   {title:'Review the source',body:'Resolve questions before reconciliation or bookkeeping.',Icon:ListChecks},
   {title:'Prepare records',body:'Download checked rows for your accounting workflow.',Icon:Download},
  ],
  focusLabel:'PRACTICE-GRADE REVIEW',
  focusTitle:'Evidence first. Then the books.',
  focusBody:'Use original narration, dates and debit or credit direction to inspect uncertain rows. Bankverto helps prepare records; professional review remains essential.',
  finalTitle:'Give every client a more organised workflow.',
  finalBody:'Set up your practice workspace, bring in client statements and keep review tied to the right source.',
  questions:['How do I keep client records separate?','Can I check the source behind each row?','Does Bankverto connect directly to accounting software?'],
 },
};
const nav=[
 {label:'Converter',href:'/bank-statement-converter'},
 {label:'Personal Finance',href:'/personal-finance'},
 {label:'CA Workspace',href:'/accountant-workspace'},
 {label:'Pricing',href:'/pricing'},
];

type ResourceDirectory={
 title:string;
 intro:string;
 groups:{title:string;description:string;Icon:LucideIcon;links:{label:string;href:string}[]}[];
 guide?:{label:string;href:string};
};
const resourceDirectories:Record<FeatureLandingKind,ResourceDirectory|null>={
 converter:{
  title:'Find the right conversion guide.',
  intro:'Choose the source format and the export you need. These are conversion guides, not separate products or workspaces.',
  groups:[
   {title:'PDF bank statements',description:'For digital and scanned PDF statement files.',Icon:FileText,links:[
    {label:'PDF to Excel',href:'/pdf-to-excel'},
    {label:'PDF to CSV',href:'/pdf-to-csv'},
    {label:'PDF to JSON',href:'/pdf-to-json'},
   ]},
   {title:'Statement images',description:'For readable JPG and PNG bank statement images.',Icon:ScanLine,links:[
    {label:'Image to Excel',href:'/image-to-excel'},
    {label:'Image to CSV',href:'/image-to-csv'},
    {label:'Image to JSON',href:'/image-to-json'},
   ]},
  ],
  guide:{label:'Read the bank statement to Excel guide',href:'/bank-statement-to-excel'},
 },
 personal:{
  title:'Two tools. One Personal workspace.',
  intro:'Budgeting and net worth planning are features within Personal Finance, not additional workspaces.',
  groups:[
   {title:'Budget tracker',description:'Set monthly spending limits and compare them with reviewed transaction categories.',Icon:WalletCards,links:[
    {label:'Explore budget tracking',href:'/budget-tracker'},
   ]},
   {title:'Net worth tracker',description:'Keep dated snapshots of assets and liabilities that you enter yourself.',Icon:Landmark,links:[
    {label:'Explore net worth tracking',href:'/net-worth-tracker'},
   ]},
  ],
 },
 ca:null,
};
const sample=[
 {date:'02 Sep',description:'Swiggy',amount:'− ₹684.00'},
 {date:'04 Sep',description:'Salary credit',amount:'+ ₹62,400.00'},
 {date:'08 Sep',description:'HDFC ERGO',amount:'− ₹1,940.00'},
];

function WindowTop({title,detail}:{title:string;detail:string}){
 return <div className={styles.windowTop}><div className={styles.windowIdentity}><span className={styles.windowMark} aria-hidden="true"/><strong>{title}</strong></div><span>{detail}</span></div>;
}
function ConverterPreview(){
 return <div className={styles.previewPanel} aria-label="Illustrative bank statement conversion interface">
  <WindowTop title="Convert & review" detail="EXAMPLE WORKFLOW"/>
  <div className={styles.converterSurface}>
   <div className={styles.documentCard}>
    <div className={styles.documentLabel}><FileText size={18} aria-hidden="true"/><span>Input document</span></div>
    <div className={styles.fileIcon}><FileText size={32} strokeWidth={1.4} aria-hidden="true"/></div>
    <strong>statement.pdf</strong><small>Sample bank statement</small>
    <div className={styles.documentRules} aria-hidden="true"><i/><i/><i/><i/><i/></div>
    <span className={styles.documentFoot}>PDF · Source file</span>
   </div>
   <div className={styles.transfer}><span className={styles.transferIcon}><ArrowRight size={18} aria-hidden="true"/></span><small>Extract<br/>and check</small></div>
   <div className={styles.ledgerCard}>
    <div className={styles.ledgerHeading}><span><CheckCircle2 size={17} aria-hidden="true"/>Transactions</span><small>Sample rows</small></div>
    <div className={styles.ledgerLabels}><span>Date / description</span><span>Amount</span></div>
    {sample.map(row=><div className={styles.ledgerRow} key={row.description}><div><small>{row.date}</small><strong>{row.description}</strong></div><span>{row.amount}</span></div>)}
   </div>
  </div>
  <div className={styles.exportFoot}><span><Check size={16} aria-hidden="true"/>Review before export</span><div><b>XLSX</b><b>CSV</b><b>JSON*</b></div></div>
 </div>;
}
const categories=[
 {label:'Insurance',amount:'₹1,940',band:'full'},
 {label:'Food & dining',amount:'₹684',band:'medium'},
 {label:'Transport',amount:'₹120',band:'small'},
];
function PersonalPreview(){
 return <div className={styles.previewPanel} aria-label="Illustrative personal finance overview">
  <WindowTop title="Personal overview" detail="SAMPLE DATA · INR"/>
  <div className={styles.personalSurface}>
   <div className={styles.previewHeading}><div><small>FINANCIAL ACTIVITY</small><h3>September overview</h3></div><span className={styles.smallPeriod}>Sep 2026</span></div>
   <div className={styles.metricGrid}><div><span>Money in</span><strong>₹62,400</strong><small>Sample credits</small></div><div><span>Money out</span><strong>₹2,744</strong><small>Sample debits</small></div></div>
   <div className={styles.spendingCard}><div className={styles.cardTop}><div><small>WHERE MONEY WENT</small><h4>Category spending</h4></div><BarChart3 size={18} aria-hidden="true"/></div>
    <div className={styles.categoryList}>{categories.map(row=><div key={row.label} className={styles.categoryRow}><div><span>{row.label}</span><strong>{row.amount}</strong></div><div className={styles.barTrack}><span data-band={row.band}/></div></div>)}</div>
   </div>
   <div className={styles.personalFoot}><CreditCard size={17} aria-hidden="true"/><span>Choose an individual account or a combined view</span><ArrowUpRight size={15} aria-hidden="true"/></div>
  </div>
 </div>;
}
function CAPreview(){
 return <div className={styles.previewPanel} aria-label="Illustrative CA client statement workspace">
  <WindowTop title="Practice workspace" detail="SAMPLE DATA"/>
  <div className={styles.caSurface}>
   <div className={styles.caSidebar}><span className={styles.sidebarLabel}>CLIENTS</span><div className={styles.selectedClient}><Building2 size={16} aria-hidden="true"/><span>Sample client A</span></div><div className={styles.sidebarClient}><Building2 size={16} aria-hidden="true"/><span>Sample client B</span></div><span className={styles.sidebarLabel}>WORKSPACE</span><div className={styles.sidebarClient}><FolderOpen size={16} aria-hidden="true"/><span>Statements</span></div><div className={styles.sidebarClient}><ListChecks size={16} aria-hidden="true"/><span>Review</span></div></div>
   <div className={styles.caRecords}><div className={styles.caTitle}><div><small>CLIENT RECORDS</small><h3>Sample client A</h3></div><span><FolderOpen size={15} aria-hidden="true"/> Client scope</span></div>
    <div className={styles.caStats}><div><small>STATEMENTS</small><strong>02</strong></div><div><small>NEEDS REVIEW</small><strong>01</strong></div></div>
    <div className={styles.caTableHeader}><span>Statement</span><span>Review</span></div>
    <div className={styles.caTableRow}><span><FileText size={17} aria-hidden="true"/> September.pdf</span><b className={styles.reviewBadge}>Review</b></div>
    <div className={styles.caTableRow}><span><FileText size={17} aria-hidden="true"/> August.pdf</span><b className={styles.checkedBadge}>Checked</b></div>
    <div className={styles.caReviewNote}><ScanLine size={17} aria-hidden="true"/><span>Check dates, amounts and original narration before export.</span></div>
   </div>
  </div>
 </div>;
}
function Preview({kind}:{kind:FeatureLandingKind}){
 return kind==='converter'?<ConverterPreview/>:kind==='personal'?<PersonalPreview/>:<CAPreview/>;
}
function EvidencePreview({kind}:{kind:FeatureLandingKind}){
 return <div className={styles.evidenceCard}>
  <div className={styles.evidenceTop}><div><span className={styles.evidenceDot}/><strong>{kind==='ca'?'Client transaction review':kind==='personal'?'Spending detail':'Transaction detail'}</strong></div><span>Illustrative record</span></div>
  <div className={styles.evidenceIdentity}><span className={styles.sourceIcon}><FileCheck2 size={22} aria-hidden="true"/></span><div><small>TRANSACTION DESCRIPTION</small><strong>Swiggy</strong><span>Food & dining · 02 Sep 2026</span></div><b>− ₹684.00</b></div>
  <div className={styles.originalField}><span>ORIGINAL BANK NARRATION</span><p>UPI/SWIGGY/402018/FOOD ORDER</p></div>
  <div className={styles.evidenceFoot}><ShieldCheck size={16} aria-hidden="true"/><span>Compare the reviewed row with the source statement.</span></div>
 </div>;
}
export default async function FeatureLanding({page,kind}:{page:PublicProductPage;kind:FeatureLandingKind}){
 const nonce=(await headers()).get('x-nonce')||undefined;
 const url=PUBLIC_SITE_ORIGIN+'/'+page.slug;
 const copy=content[kind];
 const directory=resourceDirectories[kind];
 const schema={'@context':'https://schema.org','@graph':[
  {'@type':'WebPage','@id':url+'#webpage',url,name:page.title,description:page.description,isPartOf:{'@id':PUBLIC_SITE_ORIGIN+'/#website'},breadcrumb:{'@id':url+'#breadcrumb'},about:{'@id':PUBLIC_SITE_ORIGIN+'/#application'}},
  {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[
   {'@type':'ListItem',position:1,name:'Bankverto',item:PUBLIC_SITE_ORIGIN+'/'},
   {'@type':'ListItem',position:2,name:page.name,item:url},
  ]},
 ]};
 return <main className={styles.page} data-feature-landing={kind}>
  <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
  <header className={styles.siteHeader}><div className={styles.headerInner}>
   <Brand/>
   <nav className={styles.topNav} aria-label="Product navigation"><Link href="/bank-statement-converter" aria-current={kind==='converter'?'page':undefined}>Converter</Link><PublicWorkspacesMenu activeHref={kind==='personal'?'/personal-finance':kind==='ca'?'/accountant-workspace':undefined}/><Link href="/pricing">Pricing</Link></nav>
   <div className={styles.headerActions}><Link href="/login" className={styles.loginLink}>Sign in</Link><Link href={copy.primaryHref} className={styles.headerAction}>Get started <ArrowUpRight size={16} aria-hidden="true"/></Link></div>
  </div></header>
  <div className={styles.wrap}>
   <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">{page.name}</span></nav>
   <article>
    <section className={styles.hero} aria-labelledby="feature-headline">
     <div className={styles.heroText}><p className={styles.kicker}><span aria-hidden="true"/> {copy.label}</p>
      <h1 id="feature-headline">{copy.title} <em>{copy.accent}</em></h1>
      <p className={styles.heroIntro}>{page.intro}</p>
      <div className={styles.heroActions}><Link href={copy.primaryHref} className={styles.primaryAction}>{copy.primary} <ArrowUpRight size={18} aria-hidden="true"/></Link><Link href="#how-it-works" className={styles.quietAction}>See how it works <ArrowRight size={17} aria-hidden="true"/></Link></div>
      <p className={styles.actionNote}><CheckCircle2 size={15} aria-hidden="true"/>{copy.note}</p>
     </div>
     <div className={styles.heroVisual}><Preview kind={kind}/></div>
    </section>
    <div className={styles.chipRow} aria-label="Workspace capabilities">{copy.chips.map(item=><div key={item.label}><item.Icon size={18} strokeWidth={1.7} aria-hidden="true"/><span>{item.label}</span></div>)}</div>
    <section className={styles.features} id="capabilities" aria-labelledby="features-heading">
     <div className={styles.sectionHead}><div><p className={styles.sectionKicker}>WHAT'S INSIDE</p><h2 id="features-heading">{copy.featuresTitle}</h2></div><p>{copy.featuresIntro}</p></div>
     <div className={styles.featureGrid}>{copy.features.map((item,index)=><article key={item.title} className={styles.featureCard}><div className={styles.featureCardHead}><span className={styles.iconSurface}><item.Icon size={23} strokeWidth={1.5} aria-hidden="true"/></span><span className={styles.featureNumber}>0{index+1}</span></div><h3>{item.title}</h3><p>{item.body}</p></article>)}</div>
    </section>
    <section className={styles.workflow} id="how-it-works" aria-labelledby="workflow-heading">
     <div className={styles.workflowLead}><p className={styles.sectionKicker}>A STRAIGHTFORWARD PROCESS</p><h2 id="workflow-heading">{copy.stepsTitle}</h2><p>Simple steps, with the original financial records available for checking.</p></div>
     <div className={styles.stepList}>{copy.steps.map((item,index)=><div className={styles.step} key={item.title}><span className={styles.stepIcon}><item.Icon size={23} strokeWidth={1.5} aria-hidden="true"/></span><span className={styles.stepIndex}>STEP 0{index+1}</span><h3>{item.title}</h3><p>{item.body}</p></div>)}</div>
    </section>
    <section className={styles.focusSection} aria-labelledby="focus-heading">
     <div className={styles.focusCopy}><p className={styles.sectionKicker}>{copy.focusLabel}</p><h2 id="focus-heading">{copy.focusTitle}</h2><p>{copy.focusBody}</p><Link href="/privacy" className={styles.inlineLink}>How we handle source records <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
     <EvidencePreview kind={kind}/>
    </section>
    <section className={styles.questions} aria-labelledby="questions-heading">
     <div className={styles.questionIntro}><p className={styles.sectionKicker}>GOOD TO KNOW</p><h2 id="questions-heading">A few things worth knowing.</h2><p>Use your source statement to confirm dates, amounts and balances. Features and allowances depend on your plan.</p></div>
     <div className={styles.questionList}>{page.sections.map((item,index)=><details key={item[0]}><summary><span>{copy.questions[index]||item[0]}</span><ChevronDown size={19} aria-hidden="true"/></summary><p>{item[1]}</p></details>)}</div>
    </section>
    {directory&&<section className={styles.resources} aria-labelledby="resources-heading">
     <div className={styles.resourcesHeading}><div><p className={styles.sectionKicker}>EXPLORE RELEVANT TOOLS</p><h2 id="resources-heading">{directory.title}</h2></div><p>{directory.intro}</p></div>
     <div className={styles.resourcesGrid}>{directory.groups.map(group=><article className={styles.resourceCard} key={group.title}>
      <div className={styles.resourceCardTitle}><span className={styles.resourceIcon}><group.Icon size={22} strokeWidth={1.5} aria-hidden="true"/></span><h3>{group.title}</h3></div>
      <p>{group.description}</p>
      <div className={styles.resourceLinks}>{group.links.map(link=><Link href={link.href} key={link.href}>{link.label}<ArrowUpRight size={15} aria-hidden="true"/></Link>)}</div>
     </article>)}</div>
     {directory.guide&&<p className={styles.resourceFoot}>New to statement conversion? <Link href={directory.guide.href}>{directory.guide.label}<ArrowUpRight size={15} aria-hidden="true"/></Link></p>}
    </section>}
    <section className={styles.finalCta} aria-labelledby="next-step-heading"><div><p className={styles.sectionKicker}>READY WHEN YOU ARE</p><h2 id="next-step-heading">{copy.finalTitle}</h2><p>{copy.finalBody}</p></div><Link href={copy.primaryHref} className={styles.primaryAction}>{copy.primary}<ArrowUpRight size={18} aria-hidden="true"/></Link></section>
   </article>
   <nav className={styles.related} aria-label="Other Bankverto workspaces"><span>Explore Bankverto</span><div>{nav.filter(item=>item.href!='/pricing'&&item.href!=='/'+page.slug).map(item=><Link href={item.href} key={item.href}>{item.label}<ArrowUpRight size={16} aria-hidden="true"/></Link>)}</div></nav>
  </div>
 </main>;
}
