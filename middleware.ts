import {createServerClient} from "@supabase/ssr";
import {NextResponse,type NextRequest} from "next/server";

export async function middleware(request:NextRequest){
 let response=NextResponse.next({request:{headers:request.headers}});
 const supabase=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookies:{getAll(){return request.cookies.getAll()},setAll(items){
  items.forEach(({name,value})=>request.cookies.set(name,value));
  const previousCookies=response.cookies.getAll();
  response=NextResponse.next({request:{headers:request.headers}});
  previousCookies.forEach(cookie=>response.cookies.set(cookie));
  items.forEach(({name,value,options})=>response.cookies.set(name,value,options));
 }}});
 const {data:{user}}=await supabase.auth.getUser();
 const path=request.nextUrl.pathname;
 const protectedPage=/^\/(dashboard|transactions|analytics|assistant|merchant-memory|upload|ca|settings|billing|admin|statements|workspaces)(\/|$)/.test(path);
 if(protectedPage&&!user){const url=request.nextUrl.clone();url.pathname="/login";url.search="";const redirect=NextResponse.redirect(url);response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));return redirect}
 // Supply the selected CA workspace to existing APIs even when a page link has no query string.
 const selected=request.cookies.get("bankverto_ca_workspace")?.value;
 if(user&&selected&&/^\/api\/ca(?:\/|$)/.test(path)&&!request.nextUrl.searchParams.has("workspaceId")){
  const url=request.nextUrl.clone();url.searchParams.set("workspaceId",selected);
  const rewrite=NextResponse.rewrite(url,{request:{headers:request.headers}});response.cookies.getAll().forEach(cookie=>rewrite.cookies.set(cookie));return rewrite;
 }
 return response;
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"]};
