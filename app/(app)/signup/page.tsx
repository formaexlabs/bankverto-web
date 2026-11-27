import AuthForm from '../../components/AuthForm';
import {unifiedSemanticScopeConfigured} from '@/lib/legal-policy';
export default async function Signup({searchParams}:{searchParams:Promise<{next?:string}>}){const {next}=await searchParams;return <AuthForm mode="signup" next={next} semanticAvailable={unifiedSemanticScopeConfigured(process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION)}/>}
