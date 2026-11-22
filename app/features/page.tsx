import {headers} from 'next/headers';
import Link from 'next/link';
import {
 ArrowRight,ArrowUpRight,BarChart3,BookOpen,Building2,CheckCircle2,ChevronDown,ChevronRight,CloudUpload,
 CreditCard,Download,FileCheck2,FileSpreadsheet,FileText,FolderOpen,
 Landmark,LayoutDashboard,ListChecks,MessageCircle,
 ReceiptText,ScanLine,ShieldCheck,Users,WalletCards
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import Brand from '../components/Brand';
import PublicWorkspacesMenu from '../components/PublicWorkspacesMenu';
import {PUBLIC_SITE_ORIGIN,publicPageMetadata,safeJsonLd} from '@/lib/seo';
import {statementConversionGuides} from '@/lib/statement-conversion-guides';
import {aiMoneyAssistant, subscriptionTracker} from '@/lib/personal-finance-topics';
import styles from './FeaturesPage.module.css';
import BenefitReveal from '../components/BenefitReveal';

export const metadata=publicPageMetadata({
 path:'/features',
 title:'Bank Statement Conversion, Personal Finance & CA Features | Bankverto',
 description:'Explore statement conversion to Excel, CSV and JSON, plus Bankverto’s expense tracking, budgets, subscriptions, reconciliation and CA accounting tools.',
});

type Feature={title:string;body:string;Icon:LucideIcon;href?:string};
const everydayFeatures:Feature[]=[
 {title:'Expense Tracking and Spending Categories',body:'Browse reviewed spending by category, date, and account, with meaningful money-in and money-out summaries.',Icon:BarChart3},
 {title:'Monthly Budget Tracker',body:'Set a spending limit and see what remains. Treat refunds and transfers separately from everyday expenses.',Icon:WalletCards},
 {title:'Net Worth Tracker',body:'Enter dated values for savings, property, loans, and other balances to view a manual net worth snapshot by currency.',Icon:Landmark},
 {title:'Financial Account Management',body:'Organise bank, card, and wallet statements by financial account without mixing their transactions together.',Icon:CreditCard},
 {title:'Cash Flow Analytics and Financial Reports',body:'Explore account summaries, spending patterns, money received, and reports for the dates you choose.',Icon:LayoutDashboard},
 {title:'AI Money Assistant',href:aiMoneyAssistant.path,body:'Use Money Assistant for summaries of processed transactions when your plan offers it. Optional AI answers require your consent.',Icon:MessageCircle},
 {title:'Subscription and Recurring Payment Tracker',href:subscriptionTracker.path,body:'Find recurring payments and review regular charges to see which subscriptions affect your spending.',Icon:ReceiptText},
 {title:'Merchant Name Memory',body:'Keep confirmed merchant names and transaction descriptions consistent instead of correcting the same names repeatedly.',Icon:CheckCircle2},
 {title:'Savings Goals and Debt Planning',body:'Record savings goals, due dates, or loan details and review estimates using the values you provide.',Icon:ListChecks},
];
const clientFeatures:Feature[]=[
 {title:'Client Statement Management',body:'Keep each client’s statements, transaction reviews, and periods in the right practice workspace.',Icon:FolderOpen},
 {title:'Bank Statement Transaction Review',body:'Inspect unclear amounts and descriptions against the original statement before accounting work.',Icon:ListChecks},
 {title:'Invoice Tracking and Payment Matching',body:'Record invoice details, see what remains outstanding, and confirm eligible matches to statement transactions.',Icon:ReceiptText},
 {title:'Transaction Categorisation Rules',body:'Save confirmed transaction names and categories to apply to future matching statement records.',Icon:CheckCircle2},
 {title:'Chart of Accounts Mapping',body:'Map transaction categories to accounting accounts and optional tax codes before preparing an export.',Icon:BookOpen},
 {title:'Bank Reconciliation and Exception Review',body:'Review statement exceptions, save decisions, and keep the bank evidence alongside each check.',Icon:ScanLine},
 {title:'CA Team Access and Client Portal',body:'Manage practice access by role and use the client-facing workspace view where permitted.',Icon:Users},
 {title:'Practice Reports and Accounting Exports',body:'Review practice activity and export checked records for your accounting workflow, where your plan allows.',Icon:BarChart3},
 {title:'Audit Trail and Review History',body:'Look back at important review decisions and activity records for accountability where available.',Icon:ShieldCheck},
];
const questions=[
 {question:'Which kinds of files can I use?',answer:'Bankverto works with supported bank statement PDFs, readable JPG or PNG images, spreadsheets and some native bank export files. Use the original statement from your bank when possible. This is for bank statements rather than every kind of document.'},
 {question:'Do I need to understand file formats?',answer:'No. If you simply want to review or share a table of transactions, start with a spreadsheet. Excel is a formatted workbook; CSV is a simpler table for compatible imports. JSON is mainly for structured data work and is available only on eligible plans.'},
 {question:'Can I scan a printed bank statement?',answer:'A clear photo or scan can be processed when the format is supported. Include the full page, column headings and dates, and check every important amount against the original. Blurry images, missing rows and cropped balances can lead to errors.'},
 {question:'Does Bankverto automatically connect to my bank?',answer:'Bankverto starts with the statement files you upload. Budgets and insights use reviewed records, while net worth planning uses balances you enter manually. It is not a live bank-account or investment-price feed.'},
 {question:'Can a CA use it for different clients?',answer:'Yes. The CA Workspace groups client records and includes review and accounting preparation tools. Permissions, allowances and some features depend on the practice plan. It does not replace professional judgement or automatically submit tax returns.'},
];
function DetailCard({item}:{item:Feature}){
 const Icon=item.Icon;
 return <article className={styles.featureCard}><span className={styles.featureIcon}><Icon size={22} strokeWidth={1.6} aria-hidden="true"/></span><h3>{item.href?<Link href={item.href}>{item.title}</Link>:item.title}</h3><p>{item.body}</p></article>;
}
function Illustration(){
 return <div className={styles.storyboard} aria-label="Three illustrated steps showing what Bankverto helps you do">
  <div className={styles.storyboardTop}><strong>YOUR BANKVERTO JOURNEY</strong><span>ILLUSTRATED GUIDE · NO REAL ACCOUNT DATA</span></div>
  <div className={styles.storyFrames}>
   <div className={styles.storyFrame}><span className={styles.storyNumber}>01 / ADD</span><div className={styles.storyArtwork}><span className={styles.storyPaper}><FileText size={40} strokeWidth={1.3} aria-hidden="true"/></span><span className={styles.storySpark} aria-hidden="true"/></div><strong>Bring the records</strong><p>Start with your bank statement.</p></div>
   <div className={styles.storyFrame}><span className={styles.storyNumber}>02 / REVIEW</span><div className={styles.storyArtwork}><span className={styles.storyScanner}><ScanLine size={43} strokeWidth={1.3} aria-hidden="true"/></span><span className={styles.storySpark} aria-hidden="true"/></div><strong>Make sense of it</strong><p>Check the important details.</p></div>
   <div className={styles.storyFrame}><span className={styles.storyNumber}>03 / USE</span><div className={styles.storyArtwork}><span className={styles.storyWallet}><WalletCards size={43} strokeWidth={1.3} aria-hidden="true"/></span><span className={styles.storySpark} aria-hidden="true"/></div><strong>Put it to work</strong><p>Review, plan or prepare.</p></div>
  </div>
  <div className={styles.storyboardBottom}><CheckCircle2 size={15} aria-hidden="true"/><span>Three simple starting points. Different tools for different needs.</span></div>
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
   <div className={styles.headerActions}><Link href="/login" className={styles.signIn}>Sign in</Link><Link href="/signup" className={styles.headerCta}>Create account <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
  </div></header>
  <div className={styles.wrap}>
   <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">Features</span></nav>
   <section className={styles.hero} aria-labelledby="features-heading">
    <div className={styles.heroCopy}><p className={styles.eyebrow}><span/> EVERYTHING IN ONE PLACE</p>
     <h1 id="features-heading">Bankverto features for <em>statements, finances and accounting.</em></h1>
     <p className={styles.heroIntro}>Find the right tool for your task. Turn statements into useful records, make plans for your own money, or organise client work—explained without jargon.</p>
     <div className={styles.heroActions}><Link href="/signup" className={styles.primaryCta}>Create free account <ArrowUpRight size={18} aria-hidden="true"/></Link><a href="#explore" className={styles.secondaryCta}>Browse the features <ArrowRight size={17} aria-hidden="true"/></a></div>
     <p className={styles.heroNote}>What’s available depends on your workspace and plan. All examples below use sample figures.</p>
    </div>
    <div className={styles.heroVisual}><Illustration/></div>
   </section>
   <nav id="explore" className={styles.sectionNav} aria-label="Explore feature groups">
    <a href="#convert"><FileSpreadsheet size={18} aria-hidden="true"/><span>Work with statements</span><ArrowUpRight size={15} aria-hidden="true"/></a>
    <a href="#personal"><WalletCards size={18} aria-hidden="true"/><span>Manage your money</span><ArrowUpRight size={15} aria-hidden="true"/></a>
    <a href="#clients"><Building2 size={18} aria-hidden="true"/><span>Organise client work</span><ArrowUpRight size={15} aria-hidden="true"/></a>
   </nav>
   <section id="convert" className={styles.section} aria-labelledby="convert-heading">
    <div className={styles.sectionLead}><div><p className={styles.eyebrow}>01 / BANK STATEMENTS</p><h2 id="convert-heading">From statements to something <em>you can use.</em></h2></div><p>Start with a file from your bank. Check the results, then save the transactions in a format that works for you.</p></div>
    <div className={styles.threeSteps}>
     <article id="photos-and-scans"><span className={styles.stepBadge}><CloudUpload size={22} aria-hidden="true"/></span><span className={styles.stepNumber}>STEP 01</span><h3>Bring your statement</h3><p>Upload a bank statement PDF, readable photo or scan, or a supported bank download. Keep all pages, dates and headings visible.</p><span className={styles.stepTag}>PDFs · Photos · Bank files</span></article>
     <article><span className={styles.stepBadge}><ScanLine size={22} aria-hidden="true"/></span><span className={styles.stepNumber}>STEP 02</span><h3>Check the details</h3><p>Compare names, dates, money in, money out and balances with your original. Fix unclear rows before using the results.</p><span className={styles.stepTag}>Original descriptions kept</span></article>
     <article id="save-as-spreadsheet"><span className={styles.stepBadge}><Download size={22} aria-hidden="true"/></span><span className={styles.stepNumber}>STEP 03</span><h3>Save your records</h3><p>Download a spreadsheet to sort and share, a simple table for compatible imports, or structured data when your plan includes it.</p><span className={styles.stepTag}>Excel · CSV · JSON*</span></article>
    </div>
    <div className={styles.detailSplit} id="other-file-formats">
     <div><p className={styles.eyebrow}>CHOOSE WHAT SUITS YOU</p><h3>Choose the file format your next step needs.</h3><p>For everyday use, a spreadsheet is often enough. If you’re moving records into another program, check which kind of file it accepts.</p><Link href="/" className={styles.textLink}>Open the statement converter <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
     <div className={styles.formatRows}>
      <div><span className={styles.formatIcon}><FileSpreadsheet size={20} aria-hidden="true"/></span><div><strong>A spreadsheet you can read</strong><p>Excel makes it easy to sort, filter and work through transactions.</p></div><small>Excel</small></div>
      <div><span className={styles.formatIcon}><ListChecks size={20} aria-hidden="true"/></span><div><strong>A simple table for other software</strong><p>CSV keeps the values in rows and columns without workbook formatting.</p></div><small>CSV</small></div>
      <div><span className={styles.formatIcon}><FileCheck2 size={20} aria-hidden="true"/></span><div><strong>Structured records for data tools</strong><p>JSON is for programs that need transaction details in a structured file. It is not a public conversion API.</p></div><small>JSON*</small></div>
     </div>
    </div>
    <nav className={styles.featuresGrid} aria-label="Statement conversion guides">
     {statementConversionGuides.map(guide=><article className={styles.featureCard} key={guide.path}><h3><Link href={guide.path}>{guide.title}</Link></h3><p>{guide.description}</p></article>)}
    </nav>
    <p className={styles.smallNote}>*JSON export and some other options are available only on eligible plans. This is a bank-statement workflow, not a converter for unrelated documents. Photos and scans require careful checking.</p>
   </section>
   <section id="personal" className={styles.section+' '+styles.sectionSoft} aria-labelledby="personal-heading">
    <div className={styles.sectionLead}><div><p className={styles.eyebrow}>02 / YOUR FINANCES</p><BenefitReveal id="personal-heading" text="Know your money. Plan what comes next." tone="paper"/></div><p>Everything here lives in the Personal Finance workspace. Your financial accounts and currencies stay in context.</p></div>
    <div className={styles.featuresGrid}>{everydayFeatures.map(item=><DetailCard item={item} key={item.title}/>)}</div>
    <div className={styles.personalDetails}>
     <div id="budgets"><span className={styles.miniLabel}>YOUR MONTHLY PLAN</span><h3>Budgets you can actually follow.</h3><p>Choose a spending limit for a category or for all everyday spending. See how much remains, check linked refunds and account transfers, and review earlier months as available on your plan.</p></div>
     <div id="net-worth"><span className={styles.miniLabel}>THE BIGGER PICTURE</span><h3>What you own, minus what you owe.</h3><p>Enter dated assets and debts to see a manual net worth snapshot by currency. Savings goals are not counted twice. Optional debt estimates use the rates and payments you provide—not live lender data.</p></div>
    </div>
    <Link href="/personal-finance" className={styles.sectionLink}>See the Personal Finance workspace <ArrowUpRight size={18} aria-hidden="true"/></Link>
   </section>
   <section id="clients" className={styles.section} aria-labelledby="clients-heading">
    <div className={styles.sectionLead}><div><p className={styles.eyebrow}>03 / CLIENT WORK</p><h2 id="clients-heading">A calmer way to keep <em>client records moving.</em></h2></div><p>Designed for chartered accountants, bookkeepers and practices that need each client’s bank records organised and reviewed.</p></div>
    <div className={styles.featuresGrid}>{clientFeatures.map(item=><DetailCard item={item} key={item.title}/>)}</div>
    <div className={styles.clientNote}><span className={styles.clientNoteIcon}><ShieldCheck size={24} aria-hidden="true"/></span><div><strong>Review remains part of the job.</strong><p>Bankverto helps organise and prepare records. It does not certify statements, automatically file returns or guarantee another accounting system’s import will work without checking.</p></div><Link href="/accountant-workspace">Explore CA Workspace <ArrowUpRight size={16} aria-hidden="true"/></Link></div>
   </section>
   <section className={styles.faq} aria-labelledby="faq-heading">
    <div><p className={styles.eyebrow}>GOOD TO KNOW</p><h2 id="faq-heading">Simple answers, upfront.</h2><p>Need more detail before uploading something important? These are the things worth checking.</p></div>
    <div className={styles.faqList}>{questions.map(item=><details key={item.question}><summary>{item.question}<ChevronDown size={19} aria-hidden="true"/></summary><p>{item.answer}</p></details>)}</div>
   </section>
   <section className={styles.bottomCta}><div><p className={styles.eyebrow}>READY TO EXPLORE?</p><h2>Start with the records you already have.</h2><p>Try the converter, or choose a workspace built for your finances or client work.</p></div><div><Link href="/upload" className={styles.primaryCta}>Upload a statement <ArrowUpRight size={18} aria-hidden="true"/></Link><Link href="/pricing" className={styles.pricingLink}>Compare plans <ArrowRight size={16} aria-hidden="true"/></Link></div></section>
  </div>
 </main>;
}
