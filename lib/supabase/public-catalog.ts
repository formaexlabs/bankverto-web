import {createClient} from '@supabase/supabase-js';

// This client is exclusively for the anonymous, publicly readable plan catalog.
// Never attach cookies, a user session or service-role credentials to it.
export function createPublicCatalogClient(){
 return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:(input,init)=>fetch(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000),next:{revalidate:60,tags:['public-plan-catalog']}})},
 });
}
