import {NextResponse, type NextRequest} from "next/server";
import {createServerClient} from "@supabase/ssr";

export async function GET(request:NextRequest){
 const url=new URL(request.url);
 const code=url.searchParams.get("code");
 const next=url.searchParams.get("next");
 const destination=next?.startsWith("/")&&!next.startsWith("//")?next:"/workspaces";
 const response=NextResponse.redirect(new URL(destination,url.origin));
 if(!code)return NextResponse.redirect(new URL("/login?error=invalid-link",url.origin));
 const supabase=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookies:{getAll(){return request.cookies.getAll()},setAll(items){items.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});
 const {error}=await supabase.auth.exchangeCodeForSession(code);
 if(error)return NextResponse.redirect(new URL("/login?error=expired-link",url.origin));
 return response;
}
