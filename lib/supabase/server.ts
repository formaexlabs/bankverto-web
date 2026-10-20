import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {AUTH_COOKIE_OPTIONS} from './cookie-options';
import {serviceFetch} from './service-fetch';

export async function createClient(){
 const store=await cookies();
 return createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
   cookieOptions:AUTH_COOKIE_OPTIONS,
   global:{fetch:serviceFetch},
   cookies:{
    getAll(){return store.getAll()},
    setAll(items){
     try{items.forEach(({name,value,options})=>store.set(name,value,options))}
     catch{}
    },
   },
  }
 );
}
