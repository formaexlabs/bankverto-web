import {headers} from 'next/headers';
import Link from 'next/link';
import Brand from './Brand';
import {publicProductPages,type PublicProductPage} from '@/lib/public-product-pages';
import {PUBLIC_SITE_ORIGIN,safeJsonLd} from '@/lib/seo';
import styles from './PublicProductGuide.module.css';

export default async function PublicProductGuide({page}:{page:PublicProductPage}){
 const nonce=(await headers()).get('x-nonce')||undefined;
 const url=PUBLIC_SITE_ORIGIN+'/'+page.slug;
 const schema={'@context':'https://schema.org','@graph':[
  {'@type':'WebPage','@id':url+'#webpage',url,name:page.title,description:page.description,isPartOf:{'@id':PUBLIC_SITE_ORIGIN+'/#website'},breadcrumb:{'@id':url+'#breadcrumb'},about:{'@id':PUBLIC_SITE_ORIGIN+'/#application'}},
  {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[
   {'@type':'ListItem',position:1,name:'Bankverto',item:PUBLIC_SITE_ORIGIN+'/'},
   {'@type':'ListItem',position:2,name:page.name,item:url},
  ]},
 ]};
 return <main className={styles.page}>
  <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
  <header className={styles.header}><Brand/><nav aria-label="Product navigation"><Link href="/bank-statement-converter">Converter</Link><Link href="/personal-finance">Personal Finance</Link><Link href="/accountant-workspace">CA Workspace</Link><Link href="/pricing">Pricing</Link></nav></header>
  <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Bankverto</Link><span aria-hidden="true">/</span><span aria-current="page">{page.name}</span></nav>
  <article>
   <header className={styles.hero}><p className={styles.eyebrow}>BANKVERTO · {page.name}</p><h1>{page.title}</h1><p>{page.intro}</p><div className={styles.actions}><Link className="btn primary" href="/upload">Start with a statement</Link><Link className="btn" href="/pricing">Compare plans</Link></div></header>
   <div className={styles.content}>{page.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}</div>
   <aside className={styles.note}><h2>Before you upload</h2><p>Sign in and choose the correct account or client. Keep your original statement and check extracted transactions before relying on them. Upload allowances and export formats depend on your workspace plan.</p><p><Link href="/privacy">Privacy and source retention</Link> · <Link href="/support">Conversion help</Link></p></aside>
  </article>
  <nav className={styles.related} aria-label="Explore Bankverto"><h2>Explore Bankverto</h2><ul><li><Link href="/bank-statement-to-excel">Bank statement to Excel guide</Link></li>{publicProductPages.filter(item=>item.slug!==page.slug).map(item=><li key={item.slug}><Link href={'/'+item.slug}>{item.name}</Link></li>)}</ul></nav>
 </main>;
}
