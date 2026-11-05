import {headers} from 'next/headers';
import Link from 'next/link';
import {
 ArrowRight,ArrowUpRight,BarChart3,CalendarDays,Check,CheckCircle2,
 ChevronRight,Download,FileCode2,FileSpreadsheet,FileText,Image as ImageIcon,
 Landmark,ListChecks,ScanLine,ShieldCheck,WalletCards
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import Brand from './Brand';
import PublicWorkspacesMenu from './PublicWorkspacesMenu';
import {PUBLIC_SITE_ORIGIN,safeJsonLd} from '@/lib/seo';
import type {PublicProductPage} from '@/lib/public-product-pages';
import styles from './PublicProductGuide.module.css';

type Destination='XLSX'|'CSV'|'JSON'|'BUDGET'|'NETWORTH';
type Presentation={
 kicker:string;headline:string;accent:string;source:'PDF'|'IMAGE'|'PERSONAL';
 destination:Destination;primaryLabel:string;primaryHref:string;note:string;
 highlights:[string,string,string];
 steps:[{title:string;body:string},{title:string;body:string},{title:string;body:string}];
};
const convertSteps:Presentation['steps']=[
 {title:'Bring your statement',body:'Upload a supported statement to the appropriate workspace.'},
 {title:'Review the extracted rows',body:'Check dates, debit and credit direction, amounts and original narration.'},
 {title:'Export reviewed records',body:'Choose an available format and check the result before using it.'},
];
const imageSteps:Presentation['steps']=[
 {title:'Add clear statement images',body:'Include column headings, complete rows and all relevant pages.'},
 {title:'Check the OCR results',body:'Inspect dates, decimal places and debit/credit amounts against the image.'},
 {title:'Download your records',body:'Export reviewed transactions in the format included in your plan.'},
];
const presentations:Record<string,Presentation>={
 'bank-statement-to-excel':{
  kicker:'BANK STATEMENT CONVERSION GUIDE',headline:'Bank statement to Excel,',accent:'with a review step.',
  source:'PDF',destination:'XLSX',primaryLabel:'Convert a statement',primaryHref:'/upload',
  note:'Bank statements only · Review all financial values before relying on exports',
  highlights:['PDFs and scanned statements','Review transaction details','Excel and CSV downloads'],
  steps:convertSteps,
 },
 'pdf-to-excel':{
  kicker:'PDF BANK STATEMENT CONVERTER',headline:'Bank statement PDF',accent:'to Excel.',
  source:'PDF',destination:'XLSX',primaryLabel:'Convert PDF to Excel',primaryHref:'/upload',
  note:'For bank statements, not arbitrary PDFs · Eligible plan required for export',
  highlights:['Digital and scanned PDFs','Original narration available','Excel workbook output'],
  steps:convertSteps,
 },
 'pdf-to-csv':{
  kicker:'PDF BANK STATEMENT CONVERTER',headline:'Bank statement PDF',accent:'to CSV.',
  source:'PDF',destination:'CSV',primaryLabel:'Convert PDF to CSV',primaryHref:'/upload',
  note:'For bank statements, not arbitrary PDFs · Export options depend on your plan',
  highlights:['Date and amount columns','Review before download','Plain CSV table'],
  steps:convertSteps,
 },
 'pdf-to-json':{
  kicker:'PDF BANK STATEMENT CONVERTER',headline:'Bank statement PDF',accent:'to JSON.',
  source:'PDF',destination:'JSON',primaryLabel:'Convert PDF to JSON',primaryHref:'/upload',
  note:'JSON export is plan-dependent · No public document conversion API',
  highlights:['Transaction record structure','Source-level review','Plan-enabled JSON export'],
  steps:convertSteps,
 },
 'image-to-excel':{
  kicker:'IMAGE BANK STATEMENT CONVERTER',headline:'Bank statement image',accent:'to Excel.',
  source:'IMAGE',destination:'XLSX',primaryLabel:'Convert image to Excel',primaryHref:'/upload',
  note:'For JPG or PNG bank statement images · OCR accuracy depends on readability',
  highlights:['JPG and PNG statements','OCR with transaction review','Excel workbook output'],
  steps:imageSteps,
 },
 'image-to-csv':{
  kicker:'IMAGE BANK STATEMENT CONVERTER',headline:'Bank statement image',accent:'to CSV.',
  source:'IMAGE',destination:'CSV',primaryLabel:'Convert image to CSV',primaryHref:'/upload',
  note:'For JPG or PNG bank statement images · Check OCR before exporting',
  highlights:['Readable JPG and PNG','Review dates and amounts','CSV rows for imports'],
  steps:imageSteps,
 },
 'image-to-json':{
  kicker:'IMAGE BANK STATEMENT CONVERTER',headline:'Bank statement image',accent:'to JSON.',
  source:'IMAGE',destination:'JSON',primaryLabel:'Convert image to JSON',primaryHref:'/upload',
  note:'JPG or PNG statements only · JSON export requires an eligible plan',
  highlights:['OCR source recognition','Check uncertain amounts','Structured JSON records'],
  steps:imageSteps,
 },
 'budget-tracker':{
  kicker:'PERSONAL FINANCE TOOL',headline:'Budget tracking',accent:'grounded in spending.',
  source:'PERSONAL',destination:'BUDGET',primaryLabel:'Start tracking budgets',primaryHref:'/signup',
  note:'Within Personal Finance · Budget features and active limits depend on your plan',
  highlights:['Monthly spending limits','Reviewed categories','Currency-aware budgets'],
  steps:[
   {title:'Review your transactions',body:'Bring statement activity into the right Personal financial account.'},
   {title:'Set a monthly budget',body:'Pick a currency, category and monthly spending limit.'},
   {title:'Track spending in context',body:'Check eligible expenses, transfers and refunds before changing your budget.'},
  ],
 },
 'net-worth-tracker':{
  kicker:'PERSONAL FINANCE TOOL',headline:'Net worth tracking',accent:'with dated snapshots.',
  source:'PERSONAL',destination:'NETWORTH',primaryLabel:'Start net worth planning',primaryHref:'/signup',
  note:'Manual assets and liabilities · Not a live bank or investment valuation feed',
  highlights:['Dated balance snapshots','Assets and liabilities','Totals kept by currency'],
  steps:[
   {title:'Enter what you own',body:'Add manual asset records with a value, currency and valuation date.'},
   {title:'Record what you owe',body:'Add outstanding liability balances without mixing currencies.'},
   {title:'Review your snapshot',body:'Use your entered values to understand the net position at a point in time.'},
  ],
 },
};
const related:Record<string,{label:string;href:string}[]>={
 'bank-statement-to-excel':[{label:'PDF to Excel',href:'/pdf-to-excel'},{label:'PDF to CSV',href:'/pdf-to-csv'},{label:'Main converter',href:'/bank-statement-converter'}],
 'pdf-to-excel':[{label:'PDF to CSV',href:'/pdf-to-csv'},{label:'PDF to JSON',href:'/pdf-to-json'},{label:'Image to Excel',href:'/image-to-excel'}],
 'pdf-to-csv':[{label:'PDF to Excel',href:'/pdf-to-excel'},{label:'PDF to JSON',href:'/pdf-to-json'},{label:'Image to CSV',href:'/image-to-csv'}],
 'pdf-to-json':[{label:'PDF to Excel',href:'/pdf-to-excel'},{label:'PDF to CSV',href:'/pdf-to-csv'},{label:'Image to JSON',href:'/image-to-json'}],
 'image-to-excel':[{label:'Image to CSV',href:'/image-to-csv'},{label:'Image to JSON',href:'/image-to-json'},{label:'PDF to Excel',href:'/pdf-to-excel'}],
 'image-to-csv':[{label:'Image to Excel',href:'/image-to-excel'},{label:'Image to JSON',href:'/image-to-json'},{label:'PDF to CSV',href:'/pdf-to-csv'}],
 'image-to-json':[{label:'Image to Excel',href:'/image-to-excel'},{label:'Image to CSV',href:'/image-to-csv'},{label:'PDF to JSON',href:'/pdf-to-json'}],
 'budget-tracker':[{label:'Personal Finance',href:'/personal-finance'},{label:'Net worth tracker',href:'/net-worth-tracker'}],
 'net-worth-tracker':[{label:'Personal Finance',href:'/personal-finance'},{label:'Budget tracker',href:'/budget-tracker'}],
};
const sampleRows=[
 {date:'02 Sep',name:'Swiggy',amount:'−684.00'},
 {date:'04 Sep',name:'Salary credit',amount:'+62,400.00'},
 {date:'08 Sep',name:'HDFC ERGO',amount:'−1,940.00'},
];
function PreviewHeader({label}:{label:string}){
 return <div className={styles.previewHeader}><div className={styles.previewBrand}><span className={styles.brandPixel} aria-hidden="true"/><strong>{label}</strong></div><span className={styles.demoPill}>SAMPLE DATA</span></div>;
}
function ConversionPreview({config}:{config:Presentation}){
 const isImage=config.source==='IMAGE';
 return <div className={styles.preview} aria-label="Illustrative bank statement conversion workflow">
  <PreviewHeader label="Statement review"/>
  <div className={styles.previewContent}>
   <div className={styles.sourceCard}>
    <div className={styles.mockLabel}>01 / SOURCE DOCUMENT</div>
    <div className={styles.documentSurface}>
     <div className={styles.sourceFileIcon}>{isImage?<ImageIcon size={27} strokeWidth={1.5} aria-hidden="true"/>:<FileText size={27} strokeWidth={1.5} aria-hidden="true"/>}</div>
     <div className={styles.sourceLines} aria-hidden="true"><span/><span/><span/><span/><span/></div>
     {isImage&&<div className={styles.scanCorner} aria-hidden="true"/>}
    </div>
    <strong>{isImage?'statement_image.png':'bank_statement.pdf'}</strong>
    <small>{isImage?'PNG / JPG bank image':'Original bank statement PDF'}</small>
   </div>
   <div className={styles.previewArrow}><span><ArrowRight size={17} aria-hidden="true"/></span><small>Extract<br/>and review</small></div>
   <div className={styles.outputCard}>
    <div className={styles.outputHeader}><div><span className={styles.mockLabel}>02 / REVIEWED EXPORT</span><strong>{config.destination==='XLSX'?'Spreadsheet':config.destination==='CSV'?'CSV table':'JSON records'}</strong></div><span className={styles.fileTag}>{config.destination}</span></div>
    {config.destination==='XLSX'?
     <div className={styles.sheetTable}><div className={styles.sheetColumns}><span>A · Date</span><span>B · Description</span><span>C · Amount</span></div>{sampleRows.map(row=><div key={row.name} className={styles.sheetRow}><span>{row.date}</span><span>{row.name}</span><b>{row.amount}</b></div>)}</div>
    :config.destination==='CSV'?
     <div className={styles.codeCard}><span>date,description,amount</span><span>2026-09-02,Swiggy,-684.00</span><span>2026-09-04,Salary credit,62400.00</span><span>2026-09-08,HDFC ERGO,-1940.00</span></div>
    :<div className={styles.codeCard}><span>{'{'}</span><span>&nbsp; &quot;workspaceId&quot;: &quot;sample&quot;,</span><span>&nbsp; &quot;transactions&quot;: [</span><span>&nbsp; &nbsp; {'{'} &quot;date&quot;: &quot;2026-09-02&quot;,</span><span>&nbsp; &nbsp; &nbsp; &quot;amount&quot;: -684 {'}'}</span><span>&nbsp; ]</span><span>{'}'}</span></div>}
    <div className={styles.outputMeta}><CheckCircle2 size={15} aria-hidden="true"/><span>Review the source before download</span></div>
   </div>
  </div>
  <div className={styles.previewFooter}><ShieldCheck size={16} aria-hidden="true"/><span>Illustrative interface and values · Actual output depends on source and plan</span></div>
 </div>;
}
function BudgetPreview(){
 return <div className={styles.preview} aria-label="Illustrative personal finance budget overview">
  <PreviewHeader label="Personal Finance"/>
  <div className={styles.financeSurface}>
   <div className={styles.financeHeading}><div><span className={styles.mockLabel}>SEPTEMBER BUDGET</span><h3>Monthly spending</h3></div><span className={styles.financeIcon}><WalletCards size={19} aria-hidden="true"/></span></div>
   <div className={styles.budgetAmount}><strong>₹7,250</strong><span>spent of ₹12,000</span></div>
   <div className={styles.budgetProgress} aria-label="Illustrative budget usage: 60 percent"><span/></div>
   <div className={styles.budgetMeta}><span>60% used</span><strong>₹4,750 remaining</strong></div>
   <div className={styles.financeList}><div><span><i className={styles.dotOrange}/> Food & dining</span><b>₹3,400</b></div><div><span><i className={styles.dotAmber}/> Shopping</span><b>₹2,100</b></div><div><span><i className={styles.dotGrey}/> Other spending</span><b>₹1,750</b></div></div>
   <div className={styles.financeFine}><Check size={15} aria-hidden="true"/> Sample budget in INR, not connected to an account</div>
  </div>
 </div>;
}
function NetWorthPreview(){
 return <div className={styles.preview} aria-label="Illustrative personal net worth planning snapshot">
  <PreviewHeader label="Personal Finance"/>
  <div className={styles.financeSurface}>
   <div className={styles.financeHeading}><div><span className={styles.mockLabel}>DATED FINANCIAL SNAPSHOT</span><h3>Net worth planning</h3></div><span className={styles.financeIcon}><Landmark size={19} aria-hidden="true"/></span></div>
   <div className={styles.netWorthTotal}><span>ILLUSTRATIVE NET POSITION</span><strong>₹3,05,000</strong><small>Sample balances · INR</small></div>
   <div className={styles.netWorthRows}><div><span><CheckCircle2 size={17} aria-hidden="true"/>Assets entered</span><b>₹4,50,000</b></div><div><span><Landmark size={17} aria-hidden="true"/>Liabilities entered</span><b>− ₹1,45,000</b></div></div>
   <div className={styles.financeFine}><CalendarDays size={15} aria-hidden="true"/> Manually entered snapshot · Not live market data</div>
  </div>
 </div>;
}
function Preview({config}:{config:Presentation}){
 return config.destination==='BUDGET'?<BudgetPreview/>:config.destination==='NETWORTH'?<NetWorthPreview/>:<ConversionPreview config={config}/>;
}
const isPersonal=(p:Presentation)=>p.source==='PERSONAL';
function PrimaryLink({config,footer=false}:{config:Presentation;footer?:boolean}){
 return <Link href={config.primaryHref} className={footer?styles.primaryAction+' '+styles.footerAction:styles.primaryAction}>{config.primaryLabel}<ArrowUpRight size={18} aria-hidden="true"/></Link>;
}
function SectionIcon({index,config}:{index:number;config:Presentation}){
 const icons:LucideIcon[]=isPersonal(config)?[WalletCards,BarChart3,Landmark]:[ScanLine,ListChecks,Download];
 const Icon=icons[index%icons.length];
 return <Icon size={23} strokeWidth={1.55} aria-hidden="true"/>;
}
export default async function PublicProductGuide({page}:{page:PublicProductPage}){
 const nonce=(await headers()).get('x-nonce')||undefined;
 const url=PUBLIC_SITE_ORIGIN+'/'+page.slug;
 const config=presentations[page.slug]||presentations['pdf-to-excel'];
 const parent=isPersonal(config)?'/personal-finance':'/bank-statement-converter';
 const parentLabel=isPersonal(config)?'Personal Finance':'Bank Statement Converter';
 const schema={'@context':'https://schema.org','@graph':[
  {'@type':'WebPage','@id':url+'#webpage',url,name:page.title,description:page.description,isPartOf:{'@id':PUBLIC_SITE_ORIGIN+'/#website'},breadcrumb:{'@id':url+'#breadcrumb'},about:{'@id':PUBLIC_SITE_ORIGIN+'/#application'}},
  {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[
   {'@type':'ListItem',position:1,name:'Bankverto',item:PUBLIC_SITE_ORIGIN+'/'},
   {'@type':'ListItem',position:2,name:page.name,item:url},
  ]},
 ]};
 return <main className={styles.page} data-seo-landing={page.slug}>
  <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
  <header className={styles.siteHeader}><div className={styles.headerInner}>
   <Brand/>
   <nav className={styles.topNav} aria-label="Product navigation"><Link href="/bank-statement-converter">Converter</Link><PublicWorkspacesMenu activeHref={isPersonal(config)?'/personal-finance':undefined}/><Link href="/pricing">Pricing</Link></nav>
   <div className={styles.headerActions}><Link href="/login" className={styles.login}>Sign in</Link><Link href="/signup" className={styles.headerCta}>Get started <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
  </div></header>
  <div className={styles.wrap}>
   <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={13} aria-hidden="true"/><Link href={parent}>{parentLabel}</Link><ChevronRight size={13} aria-hidden="true"/><span aria-current="page">{page.name}</span></nav>
   <article>
    <section className={styles.hero} aria-labelledby="seo-hero-heading">
     <div className={styles.heroContent}>
      <p className={styles.kicker}><span aria-hidden="true"/>{config.kicker}</p>
      <h1 id="seo-hero-heading">{config.headline} <em>{config.accent}</em></h1>
      <p className={styles.intro}>{page.intro}</p>
      <div className={styles.heroActions}><PrimaryLink config={config}/><a href="#how-it-works" className={styles.secondaryAction}>How it works <ArrowRight size={17} aria-hidden="true"/></a></div>
      <p className={styles.heroNote}><CheckCircle2 size={16} aria-hidden="true"/>{config.note}</p>
     </div>
     <div className={styles.previewFrame}><Preview config={config}/></div>
    </section>
    <div className={styles.proofStrip} aria-label="Key features">{config.highlights.map((point,index)=>{const icons=[ScanLine,CheckCircle2,FileSpreadsheet];const Icon=icons[index];return <div key={point}><Icon size={18} strokeWidth={1.7} aria-hidden="true"/><span>{point}</span></div>})}</div>
    <section className={styles.features} id="details" aria-labelledby="details-heading">
     <div className={styles.sectionLead}><div><p className={styles.sectionKicker}>MADE FOR THE JOB</p><h2 id="details-heading">{isPersonal(config)?'Your money, with more context.':'Useful records. Clearer next steps.'}</h2></div><p>{isPersonal(config)?'These tools belong inside Personal Finance. They are designed to help you plan from reviewed data or balances you enter yourself.':'Different files and export formats need different checks. Understand the details before you use an extracted statement.'}</p></div>
     <div className={styles.featureGrid}>{page.sections.map(([heading,body],index)=><section className={styles.featureCard} key={heading}>
      <div className={styles.cardHead}><span className={styles.featureIcon}><SectionIcon index={index} config={config}/></span><span className={styles.cardNumber}>{String(index+1).padStart(2,'0')}</span></div>
      <h3>{heading}</h3><p>{body}</p>
     </section>)}</div>
    </section>
    <section className={styles.workflow} id="how-it-works" aria-labelledby="workflow-heading">
     <div className={styles.workflowIntro}><p className={styles.sectionKicker}>HOW IT WORKS</p><h2 id="workflow-heading">{isPersonal(config)?'Make each decision with context.':'From statement to reviewed records.'}</h2><p>{isPersonal(config)?'Use the appropriate Personal Finance tools with financial information you have verified.':'A simple workflow, with a deliberate review stage before you rely on extracted values.'}</p></div>
     <div className={styles.steps}>{config.steps.map((step,index)=><div className={styles.step} key={step.title}><div className={styles.stepIcon}><span>0{index+1}</span></div><div><h3>{step.title}</h3><p>{step.body}</p></div></div>)}</div>
    </section>
    <section className={styles.trust} aria-labelledby="trust-heading"><span className={styles.trustIcon}><ShieldCheck size={24} strokeWidth={1.6} aria-hidden="true"/></span><div><h2 id="trust-heading">{isPersonal(config)?'Keep your financial context accurate.':'Review the original before relying on an export.'}</h2><p>{isPersonal(config)?'Statement-derived spending and manually entered planning balances are different sources. Check currencies, dates and records before drawing conclusions.':'Conversion is a starting point, not a guarantee of perfect extraction. Check source dates, amounts and debit or credit direction before accounting or sharing.'}</p></div><Link href="/privacy">Privacy &amp; retention <ArrowUpRight size={17} aria-hidden="true"/></Link></section>
    <section className={styles.related} aria-labelledby="related-heading"><div className={styles.sectionLead}><div><p className={styles.sectionKicker}>KEEP EXPLORING</p><h2 id="related-heading">{isPersonal(config)?'More from Personal Finance.':'Choose the format that fits.'}</h2></div><p>Browse relevant tools and formats without leaving the Bankverto experience.</p></div><nav aria-label="Related Bankverto guides" className={styles.relatedLinks}>{(related[page.slug]||related['pdf-to-excel']).map(item=><Link href={item.href} key={item.href}>{item.label}<ArrowUpRight size={17} aria-hidden="true"/></Link>)}</nav></section>
    <section className={styles.finalCta} aria-labelledby="next-heading"><div><p className={styles.sectionKicker}>START WITH BANKVERTO</p><h2 id="next-heading">{isPersonal(config)?'Bring more clarity to your finances.':'Make your statement usable.'}</h2><p>{isPersonal(config)?'Create a Personal Finance workspace to explore the tools available on your plan.':'Upload a supported statement, review the extracted rows and export in an eligible format.'}</p></div><PrimaryLink config={config} footer/></section>
   </article>
  </div>
 </main>;
}
