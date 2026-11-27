import FeatureLanding from '../../components/FeatureLanding';
import {publicProductPages} from '@/lib/public-product-pages';
import {publicPageMetadata} from '@/lib/seo';
const page=publicProductPages.find(item=>item.slug==="personal-finance")!;
export const metadata=publicPageMetadata({path:'/personal-finance',title:page.title+' | Bankverto',description:page.description});
export default function Page(){return <FeatureLanding page={page} kind="personal"/>;}
