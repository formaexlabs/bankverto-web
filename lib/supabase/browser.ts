import {createBrowserClient} from '@supabase/ssr';
import {AUTH_COOKIE_OPTIONS} from './cookie-options';
import {browserFetch} from './browser-fetch';

export function createClient(){
 return createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
   cookieOptions:AUTH_COOKIE_OPTIONS,
   global:{fetch:browserFetch},
   auth:{
    persistSession:true,
    autoRefreshToken:true,
    detectSessionInUrl:true,
   },
  }
 );
}
