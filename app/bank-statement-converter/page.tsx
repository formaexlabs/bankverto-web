import FeatureLanding from '../components/FeatureLanding';
import {publicProductPages} from '@/lib/public-product-pages';
import {publicPageMetadata} from '@/lib/seo';
const page=publicProductPages.find(item=>item.slug==="bank-statement-converter")!;
export const metadata=publicPageMetadata({path:'/bank-statement-converter',title:page.title+' | Bankverto',description:page.description});
export default function Page(){return <FeatureLanding page={page} kind="converter"/>;}
