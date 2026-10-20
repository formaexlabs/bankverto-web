import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {TERMS_VERSION,PRIVACY_VERSION,validPolicyAcceptance} from '@/lib/legal-policy';
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});
 const body=await request.json().catch(()=>null);
 if(!validPolicyAcceptance(body))return NextResponse.json({error:'Read the current policies and confirm your acceptance and age.'},{status:400});
 const {error}=await s.rpc('accept_current_legal_terms',{p_terms_version:TERMS_VERSION,p_privacy_version:PRIVACY_VERSION,p_adult_confirmed:true});
 if(error)return NextResponse.json({error:'Acceptance could not save. Please retry.'},{status:503});
 const {data,error:readError}=await s.from('legal_acceptances').select('accepted_at').eq('user_id',user.id).eq('terms_version',TERMS_VERSION).single();
 if(readError||!data)return NextResponse.json({error:'Acceptance was recorded but confirmation could not load. Refresh Policies.'},{status:503});
 return NextResponse.json({acceptedAt:data.accepted_at,termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION});
}
