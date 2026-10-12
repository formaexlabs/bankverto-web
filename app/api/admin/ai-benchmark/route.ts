import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export const maxDuration=60;
const NO_STORE={'Cache-Control':'private, no-store'};

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(!origin||origin!==new URL(request.url).origin)return NextResponse.json({error:'Not found'},{status:404,headers:NO_STORE});
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Not found'},{status:404,headers:NO_STORE});
 const {data:isAdmin,error:adminError}=await s.rpc('is_admin');
 if(adminError||isAdmin!==true)return NextResponse.json({error:'Not found'},{status:404,headers:NO_STORE});
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!['qwen','qwen_tuned','baseline'].includes(body.model))
  return NextResponse.json({error:'Choose the benchmark model.'},{status:400,headers:NO_STORE});
 const base=(process.env.PROCESSING_API_URL||'').replace(/\/$/,'');
 const secret=process.env.PROCESSING_SHARED_SECRET;
 if(!base||!secret)return NextResponse.json({error:'Benchmark service is not configured.'},{status:503,headers:NO_STORE});
 try{
  const res=await fetch(base+'/v1/internal/ai-model-benchmark',{
   method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
   body:JSON.stringify({model:body.model}),cache:'no-store',signal:AbortSignal.timeout(50000),
  });
  if(!res.ok)return NextResponse.json({error:res.status===429?'Free AI capacity is temporarily exhausted.':'Benchmark request failed. Try later.'},{status:res.status===429?429:503,headers:NO_STORE});
  const payload=await res.json().catch(()=>null);
  if(payload?.fixture!=='synthetic'||payload?.provider_calls!==1||payload?.benchmark_rows!==8||typeof payload?.schema_valid!=='boolean')
   return NextResponse.json({error:'Benchmark returned an invalid result.'},{status:502,headers:NO_STORE});
  const fields=['rows','type_matches','category_matches','name_matches','subscription_matches','review_flags'] as const;
  const accuracy:Record<string,number>={};
  for(const name of fields)if(Number.isSafeInteger(payload.accuracy?.[name]))accuracy[name]=payload.accuracy[name];
  return NextResponse.json({
   fixture:'synthetic',mode:payload.mode,fixture_version:payload.fixture_version,model:payload.model,benchmark_rows:8,schema_valid:payload.schema_valid,
   accuracy:payload.schema_valid?accuracy:null,
   latency_ms:Number.isFinite(payload.latency_ms)?payload.latency_ms:null,
   input_tokens:Number.isSafeInteger(payload.input_tokens)?payload.input_tokens:null,
   output_tokens:Number.isSafeInteger(payload.output_tokens)?payload.output_tokens:null,
   reasoning_tokens:Number.isSafeInteger(payload.reasoning_tokens)?payload.reasoning_tokens:null,
   estimated_neurons:Number.isFinite(payload.estimated_neurons)?payload.estimated_neurons:null,
  },{headers:NO_STORE});
 }catch{return NextResponse.json({error:'Benchmark service is unavailable.'},{status:503,headers:NO_STORE});}
}
