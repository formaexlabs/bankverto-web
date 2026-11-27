import FeatureLanding from '../../components/FeatureLanding';
import {publicProductPages} from '@/lib/public-product-pages';
import {publicPageMetadata} from '@/lib/seo';
const page=publicProductPages.find(item=>item.slug==="accountant-workspace")!;
export const metadata=publicPageMetadata({path:'/accountant-workspace',title:'CA Bank Statement to Tally XML Workspace | Bankverto',description:page.description});
export default function Page(){return <FeatureLanding page={page} kind="ca"/>;}
