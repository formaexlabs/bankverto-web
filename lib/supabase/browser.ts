import {createBrowserClient} from '@supabase/ssr';
import posthog from 'posthog-js';
import {AUTH_COOKIE_OPTIONS} from './cookie-options';
import {serviceFetch} from './service-fetch';
import {clearUploadResumeState,pruneUploadResumeState} from '../upload-resume';
let browserClient:ReturnType<typeof createBrowserClient<any>>|undefined;
let resumeOwner:string|null|undefined;
const posthogConfigured=Boolean(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN&&process.env.NEXT_PUBLIC_POSTHOG_HOST);

function identifyUser(user:{id:string;email?:string}){
 if(!posthogConfigured)return;
 posthog.identify(user.id,user.email?{email:user.email}:undefined);
}

export function createClient(){
 if(!browserClient){
  browserClient=createBrowserClient(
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
  pruneUploadResumeState();
  
  browserClient.auth.onAuthStateChange((event,session)=>{
   const owner=session?.user.id??null;
   if(event==='SIGNED_OUT'){
    if(posthogConfigured)posthog.reset();
   }else if((event==='INITIAL_SESSION'||event==='SIGNED_IN')&&session?.user){
    if(resumeOwner&&resumeOwner!==owner&&posthogConfigured)posthog.reset();
    identifyUser(session.user);
   }
   if(event==='SIGNED_OUT'||(event==='INITIAL_SESSION'&&owner===null)||(resumeOwner!==undefined&&resumeOwner!==owner))clearUploadResumeState();
   resumeOwner=owner;
  });
 }
 return browserClient;
}

