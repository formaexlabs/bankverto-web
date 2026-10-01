import {createServerClient} from "@supabase/ssr";
import {NextResponse,type NextRequest} from "next/server";
import {AUTH_COOKIE_OPTIONS} from "@/lib/supabase/cookie-options";

export async function proxy(request:NextRequest){
 const path=request.nextUrl.pathname;
 const machineRoute=path==='/api/billing/webhook'||path==='/api/queues/process';
 if(path.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(request.method)&&!machineRoute){
  const origin=request.headers.get('origin');
  if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:'Request origin is not allowed.'},{status:403});
  if(request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'Cross-site request rejected.'},{status:403});
 }
 let response=NextResponse.next({request:{headers:request.headers}});
 if(machineRoute)return response;
 const pendingCookies=new Map<string,{name:string;value:string;options:any}>();
 const supabase=createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
   cookieOptions:AUTH_COOKIE_OPTIONS,
   cookies:{
    getAll(){return request.cookies.getAll()},
    setAll(items){
     items.forEach(({name,value,options})=>{
      request.cookies.set(name,value);
      pendingCookies.set(name,{name,value,options});
     });
     response=NextResponse.next({request:{headers:request.headers}});
     pendingCookies.forEach(({name,value,options})=>response.cookies.set(name,value,options));
    },
   },
  }
 );
 const {data:{user}}=await supabase.auth.getUser();
 const protectedPage=/^\/(dashboard|transactions|analytics|assistant|merchant-memory|upload|ca|settings|billing|admin|support|statements|workspaces)(\/|$)/.test(path);
 if(protectedPage&&!user){const url=request.nextUrl.clone();url.pathname="/login";url.search="";const redirect=NextResponse.redirect(url);response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));return redirect}
 if(user&&(path==="/login"||path==="/signup")){const url=request.nextUrl.clone();url.pathname="/workspaces";url.search="";const redirect=NextResponse.redirect(url);response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));return redirect}
 if(user&&path.startsWith('/api/')){
  const bucket=path.startsWith('/api/export/')?'export':path==='/api/assistant'?'assistant':path==='/api/process'?'processing':'api';
  const quota=await supabase.rpc('consume_api_quota',{p_bucket:bucket});
  if(quota.error)return NextResponse.json({error:'Request limits could not be checked. Try again shortly.'},{status:503});
  if(quota.data!==true)return NextResponse.json({error:'Too many requests. Try again in a minute.'},{status:429,headers:{'Retry-After':'60'}});
 }
 // Supply the selected CA workspace to existing APIs even when a page link has no query string.
 const selected=request.cookies.get("bankverto_ca_workspace")?.value;
 if(user&&selected&&/^\/api\/ca(?:\/|$)/.test(path)&&!request.nextUrl.searchParams.has("workspaceId")){
  const url=request.nextUrl.clone();url.searchParams.set("workspaceId",selected);
  const rewrite=NextResponse.rewrite(url,{request:{headers:request.headers}});response.cookies.getAll().forEach(cookie=>rewrite.cookies.set(cookie));return rewrite;
 }
 return response;
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"]};
