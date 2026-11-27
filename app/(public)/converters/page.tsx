import {statementImportGuides} from '@/lib/statement-import-guides';
import Link from 'next/link';
import {bankConverterGuides} from '@/lib/bank-converter-guides';
import {publicPageMetadata} from '@/lib/seo';
import styles from '@/app/components/FeatureLanding.module.css';
export const metadata=publicPageMetadata({path:'/converters',title:'Bank Statement Converter Directory | Bankverto',description:'Find bank-specific statement download and conversion guides for India, the US, the UK and international accounts.'});
export default function ConverterDirectory(){
 return <main className={styles.page}><div className={styles.wrap}><nav className={styles.breadcrumb}><Link href="/">Home</Link> / Converters</nav><article className={styles.topicArticle}><h1>Bank statement converter directory</h1><p className={styles.guideIntro}>Choose your bank or card provider for official statement download guidance and a practical review checklist. These guides do not guarantee support for every bank product or historical layout.</p>{[...new Set(bankConverterGuides.map(g=>g.market))].map(market=><section key={market}><h2>{market}</h2><nav className={styles.guideRelated} aria-label={market+' guides'}>{bankConverterGuides.filter(g=>g.market===market).map(g=><Link key={g.slug} href={'/converters/'+g.slug}>{g.title}</Link>)}</nav></section>)}<section><h2>Comparison and import guides</h2><nav className={styles.guideRelated}>{statementImportGuides.map(g=><Link key={g.slug} href={"/guides/"+g.slug}>{g.title}</Link>)}</nav></section><p><Link href="/features">View all conversion formats</Link></p></article></div></main>;
}
