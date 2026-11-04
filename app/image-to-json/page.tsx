import PublicProductGuide from '../components/PublicProductGuide';
import {publicProductPages} from '@/lib/public-product-pages';
import {publicPageMetadata} from '@/lib/seo';
const page=publicProductPages.find(item=>item.slug==="image-to-json")!;
export const metadata=publicPageMetadata({path:'/image-to-json',title:page.title+' | Bankverto',description:page.description});
export default function Page(){return <PublicProductGuide page={page}/>;}
