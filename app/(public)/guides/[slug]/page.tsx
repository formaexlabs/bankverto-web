import Link from 'next/link';
import {notFound} from 'next/navigation';
import {headers} from 'next/headers';
import {statementImportGuides} from '@/lib/statement-import-guides';
import {PUBLIC_SITE_ORIGIN,publicPageMetadata,safeJsonLd} from '@/lib/seo';
import styles from '@/app/components/FeatureLanding.module.css';
type Params={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Params){
 const {slug}=await params,guide=statementImportGuides.find(g=>g.slug===slug);
 return guide?publicPageMetadata({path:`/guides/${slug}`,title:guide.title+' | Bankverto',description:guide.description}):{};
}
export default async function Guide({params}:Params){
 const {slug}=await params,guide=statementImportGuides.find(g=>g.slug===slug);
 if(!guide)notFound();
 const nonce=(await headers()).get('x-nonce')||undefined;
 return <main className={styles.page}><script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[['Home','/'],['Converters','/converters'],[guide.title,'/guides/'+slug]].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:PUBLIC_SITE_ORIGIN+path}))})}}/><div className={styles.wrap}><nav className={styles.breadcrumb}><Link href="/">Home</Link> / <Link href="/converters">Converters</Link> / Guide</nav><div className={styles.guideLayout}><article className={styles.topicArticle}><p className={styles.guideEyebrow}>WORKFLOW GUIDE</p><h1>{guide.title}</h1><p className={styles.guideIntro}>{guide.description}</p>{guide.sections.map(([h,p])=><section key={h}><h2>{h}</h2><p>{p}</p></section>)}<section><h2>Official documentation</h2><p>Reviewed 27 November 2026. Check the provider’s current documentation for changes in available formats, features and release behavior.</p><ul>{guide.sources.map(([name,url])=><li key={url}><a href={url} rel="noopener noreferrer">{name}</a></li>)}</ul></section><nav className={styles.guideRelated}><h2>Related guides</h2><Link href={guide.related}>Bankverto conversion guide</Link>{statementImportGuides.filter(g=>g.slug!==slug).map(g=><Link key={g.slug} href={'/guides/'+g.slug}>{g.title}</Link>)}<Link href="/converters">All bank converters</Link></nav></article><aside className={styles.guideAside}><div className={styles.guideActionPanel}><h2>Explore the converter</h2><p>Review the available formats and source-review workflow. Sign-in is required for actual processing.</p><Link href="/features" className={styles.headerAction}>View features</Link></div></aside></div></div></main>;
}
