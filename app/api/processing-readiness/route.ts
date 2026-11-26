import {unifiedSemanticScopeConfigured} from '@/lib/legal-policy';
import {NextResponse} from 'next/server';
import {processingReadiness} from '@/lib/processing-readiness';
import {createClient} from '@/lib/supabase/server';
export async function GET(){
 const headers={'Cache-Control':'private, no-store'};
 const supabase=await createClient();
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user)return NextResponse.json({error:'Authentication required'},{status:401,headers});
 return NextResponse.json({...await processingReadiness(),semanticEnrichmentAvailable:unifiedSemanticScopeConfigured(process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION)},{headers});
}

