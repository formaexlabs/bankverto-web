import {createBrowserClient} from '@supabase/ssr';
import {AUTH_COOKIE_OPTIONS} from './cookie-options';

let browserClient:ReturnType<typeof createBrowserClient>|undefined;

export function createClient(){
 if(browserClient)return browserClient;
 browserClient=createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
   cookieOptions:AUTH_COOKIE_OPTIONS,
   auth:{
    persistSession:true,
    autoRefreshToken:true,
    detectSessionInUrl:true,
   },
  }
 );
 return browserClient;
}
