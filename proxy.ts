import {anonymousPreviewConfig} from './lib/anonymous-preview';
import {statementImportGuides} from './lib/statement-import-guides';
import {bankConverterGuides} from './lib/bank-converter-guides';
import {securityPolicy} from "@/lib/security-policy";
import {createServerClient} from "@supabase/ssr";
import {NextResponse,type NextRequest} from "next/server";
import {AUTH_COOKIE_OPTIONS} from "@/lib/supabase/cookie-options";
import {serviceFetch} from "@/lib/supabase/service-fetch";
import {isMachineRoute} from "@/lib/machine-routes";
import {isProtectedPage,safeReturnTo} from "@/lib/navigation";

// These public GET/HEAD pages don't use a visitor's session in proxy routing.
// Avoid a remote Supabase auth.getUser() call for every public navigation.
// Login, signup, APIs, workspace pages and policy/support account workflows
// deliberately keep the existing authenticated path.
const publicFastPaths=new Set([
 '/', '/features', '/personal-finance', '/converters',
 ...bankConverterGuides.map(g=>'/converters/'+g.slug),
 ...statementImportGuides.map(g=>'/guides/'+g.slug),
 '/personal-finance/subscription-tracker', '/personal-finance/ai-money-assistant',
 '/features/pdf-bank-statement-converter', '/features/image-bank-statement-converter',
 '/features/bank-export-converter', '/features/bank-statement-to-tally-xml',
 '/features/password-protected-bank-statement-converter', '/features/credit-card-statement-converter',
 '/accountant-workspace', '/pricing', '/terms', '/privacy', '/refunds',
 '/cookies', '/contact', '/subprocessors',
]);

const trialPaths=new Set(['/try-converter','/try-converter/upload','/api/anonymous-preview/verify','/try-converter/upload/convert']);
function privateResponse(response:NextResponse){
 response.headers.set('Cache-Control','private, no-store, max-age=0');
 response.headers.set('CDN-Cache-Control','no-store');
 response.headers.set('Vercel-CDN-Cache-Control','no-store');
 response.headers.set('X-Robots-Tag','noindex, nofollow');
 return response;
}

export async function proxy(request:NextRequest){
 const nonce=Buffer.from(crypto.randomUUID()).toString('base64');
 // Only an explicitly flagged Vercel Preview may render without database credentials.
 // A mistaken flag on Production is ignored; a credentialed Preview with this flag is blocked.
 const designPreview=process.env.VERCEL_ENV==='preview'&&process.env.BANKVERTO_DESIGN_PREVIEW==='1';
 const path=request.nextUrl.pathname;
 const trialConfig=trialPaths.has(path)?anonymousPreviewConfig():null;
 const trial=trialConfig&&['/try-converter','/try-converter/upload'].includes(path)?(path==='/try-converter'?'challenge':'upload'):null;
 const policy=securityPolicy(nonce,process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NODE_ENV==='development',designPreview,trial);
 // Always replace client-supplied CSP/nonce headers before Next renders scripts.
 const headers=new Headers(request.headers);
 headers.set('x-nonce',nonce);headers.set('Content-Security-Policy',policy);
 const response=designPreview?handleDesignPreview(request,headers):trialPaths.has(path)&&(!trialConfig||request.nextUrl.origin!=='https://'+trialConfig.host)?privateResponse(new NextResponse(null,{status:404})):await handleRequest(request,headers);
 response.headers.set('Content-Security-Policy',policy);
 // HTML nonces cannot be reused by a CDN cache.
 response.headers.set('Cache-Control','private, no-store, max-age=0');
 response.headers.set('CDN-Cache-Control','no-store');
 response.headers.set('Vercel-CDN-Cache-Control','no-store');
 return response;
}

function handleDesignPreview(request:NextRequest,headers:Headers){
 const path=request.nextUrl.pathname;
 const isolated=!process.env.NEXT_PUBLIC_SUPABASE_URL&&!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY&&!process.env.SUPABASE_SERVICE_ROLE_KEY;
 const read=request.method==='GET'||request.method==='HEAD';
 if(path==='/admin'||path.startsWith('/admin/'))return privateResponse(new NextResponse(null,{status:404}));
 if(isolated&&read&&path==='/robots.txt')return privateResponse(new NextResponse('User-agent: *\nDisallow: /\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}}));
 if(isolated&&read&&(publicFastPaths.has(path)||path==='/sitemap.xml'||path==='/manifest.webmanifest'||path==='/opengraph-image'))
  return privateResponse(NextResponse.next({request:{headers}}));
 return privateResponse(new NextResponse('Design-only preview. Accounts, financial data, payments and other services are unavailable.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}));
}

async function handleRequest(request:NextRequest,headers:Headers){
 const path=request.nextUrl.pathname;
 // Retired human routes must not propagate obsolete invitation secrets into
 // a login return URL. Forward only a syntactically valid workspace scope.
 if(['GET','HEAD'].includes(request.method)&&['/ca/invite/accept','/ca/invites','/ca/requests'].includes(path)){
  const workspaceId=request.nextUrl.searchParams.get('workspaceId');
  const safeScope=path!=='/ca/invite/accept'&&workspaceId&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId);
  const destination=new URL(safeScope?'/ca/documents':'/workspaces',request.nextUrl.origin);
  if(safeScope)destination.searchParams.set('workspaceId',workspaceId!);
  else destination.searchParams.set('choose','1');
  return privateResponse(NextResponse.redirect(destination,307));
 }
 // Move human page traffic to the owned domain while preserving legacy
 // provider callbacks and in-flight authentication exchanges on their origin.
 if(request.nextUrl.hostname==='bankverto.vercel.app'
   &&['GET','HEAD'].includes(request.method)
   &&!path.startsWith('/api/')&&!path.startsWith('/auth/')){
  const destination=new URL('https://bankverto.com');
  destination.pathname=path;
  destination.search=request.nextUrl.search;
  return NextResponse.redirect(destination,308);
 }
 const machineRoute=isMachineRoute(path);
 if(path.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(request.method)&&!machineRoute){
  const origin=request.headers.get('origin');
  if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:'Request origin is not allowed.'},{status:403});
  if(request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'Cross-site request rejected.'},{status:403});
 }
 let response=NextResponse.next({request:{headers}});
 if(machineRoute)return privateResponse(response);
 // Preserve nonce CSP, private cache policy, domain redirects and API protections
 // while eliminating unneeded authentication network traffic on public pages.
 if((request.method==='GET'||request.method==='HEAD')&&publicFastPaths.has(path))return response;
 // These exact endpoints own their separate one-use quota and strict origin checks.
 if(trialPaths.has(path))return privateResponse(response);
 const pendingCookies=new Map<string,{name:string;value:string;options:any}>();
 const supabase=createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
   cookieOptions:AUTH_COOKIE_OPTIONS,
   global:{fetch:serviceFetch},
   cookies:{
    getAll(){return request.cookies.getAll()},
    setAll(items){
     items.forEach(({name,value,options})=>{
      request.cookies.set(name,value);
      pendingCookies.set(name,{name,value,options});
     });
     headers.set("cookie",request.headers.get("cookie")||"");
     response=NextResponse.next({request:{headers}});
     pendingCookies.forEach(({name,value,options})=>response.cookies.set(name,value,options));
    },
   },
  }
 );
 const copyPendingCookies=(target:NextResponse)=>{
  pendingCookies.forEach(({name,value,options})=>target.cookies.set(name,value,options));
  return privateResponse(target);
 };
 const {data:{user}}=await supabase.auth.getUser();
 const protectedPage=isProtectedPage(path);
 // The owner-only administration route must not advertise its existence
 // through a sign-in redirect to anonymous visitors. The server layout
 // independently returns notFound() to non-owner authenticated accounts.
 if(!user&&(path==='/admin'||path.startsWith('/admin/')))
  return copyPendingCookies(new NextResponse(null,{status:404}));
 if(protectedPage&&!user){const url=request.nextUrl.clone();url.pathname="/login";url.search="";url.searchParams.set('next',path+request.nextUrl.search);return copyPendingCookies(NextResponse.redirect(url))}
 if(user&&(path==="/login"||path==="/signup")){const destination=safeReturnTo(request.nextUrl.searchParams.get('next'));return copyPendingCookies(NextResponse.redirect(new URL(destination,request.url)))}
 if(user&&path.startsWith('/api/')){
  // Feature handlers charge their own export/processing/assistant buckets.
  // Polling and ordinary reads use only the general request allowance.
  const quota=await supabase.rpc('consume_api_quota',{p_bucket:'api'});
  if(quota.error)return copyPendingCookies(NextResponse.json({error:'Request limits could not be checked. Try again shortly.'},{status:503}));
  if(quota.data!==true)return copyPendingCookies(NextResponse.json({error:'Too many requests. Try again in a minute.'},{status:429,headers:{'Retry-After':'60'}}));
 }
 // Supply the selected CA workspace to existing APIs even when a page link has no query string.
 const selected=request.cookies.get("bankverto_ca_workspace")?.value;
 if(user&&selected&&/^\/api\/ca(?:\/|$)/.test(path)&&!request.nextUrl.searchParams.has("workspaceId")){
  const url=request.nextUrl.clone();url.searchParams.set("workspaceId",selected);
  return copyPendingCookies(NextResponse.rewrite(url,{request:{headers}}));
 }
 return user||protectedPage||path.startsWith('/api/')||pendingCookies.size?privateResponse(response):response;
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$).*)"]};
