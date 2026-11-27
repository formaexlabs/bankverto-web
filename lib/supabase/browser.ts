import {createBrowserClient} from '@supabase/ssr';
import {AUTH_COOKIE_OPTIONS} from './cookie-options';
import {serviceFetch} from './service-fetch';
import {clearUploadResumeState,pruneUploadResumeState} from '../upload-resume';
const observed=new WeakSet<object>();
let resumeOwner:string|null|undefined;

export function createClient(){
 const client=createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
   cookieOptions:AUTH_COOKIE_OPTIONS,
   global:{fetch:serviceFetch},
   auth:{
    persistSession:true,
    autoRefreshToken:true,
    detectSessionInUrl:true,
   },
  }
 );
 if(typeof window!=='undefined'&&!observed.has(client)){
  observed.add(client);pruneUploadResumeState();
  client.auth.onAuthStateChange((event,session)=>{
   const owner=session?.user.id??null;
   if(event==='SIGNED_OUT'||(event==='INITIAL_SESSION'&&owner===null)||(resumeOwner!==undefined&&resumeOwner!==owner)){
    clearUploadResumeState();
    if(typeof document!=='undefined')for(const key of ['bankverto_last_workspace','bankverto_ca_workspace'])document.cookie=key+'=; Path=/; Max-Age=0; SameSite=Lax; Secure';
    try{for(let i=sessionStorage.length-1;i>=0;i--){const key=sessionStorage.key(i);if(key?.startsWith('bankverto-client:'))sessionStorage.removeItem(key)}}catch{}
   }
   resumeOwner=owner;
  });
 }
 return client;
}

