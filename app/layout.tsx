import type {Metadata,Viewport} from "next";
import localFont from "next/font/local";
import "./styles/cascade.css";

import PersistentShell from "./components/PersistentShell";
import {PUBLIC_SITE_ORIGIN, PUBLIC_OG_IMAGE, HOME_TITLE} from "@/lib/seo";

const jakarta=localFont({src:"./fonts/plus-jakarta-sans.woff2",weight:"200 800",display:"swap",variable:"--font-jakarta",adjustFontFallback:"Arial"});

export const metadata:Metadata={
 metadataBase:new URL(PUBLIC_SITE_ORIGIN),
 applicationName:"Bankverto",
 title:HOME_TITLE,
 description:"Import bank statements, review transactions and export checked records in Personal and CA workspaces. Supports PDF, CSV, Excel and native statement formats.",
 openGraph:{
  type:"website",locale:"en_IN",siteName:"Bankverto",
  images:[{url:PUBLIC_OG_IMAGE,width:1200,height:630,alt:"Bankverto — financial records, made reviewable"}],
 },
 twitter:{card:"summary_large_image",images:[PUBLIC_OG_IMAGE]},
 icons:{icon:[{url:"/icon.svg?v=20261009b",type:"image/svg+xml"},{url:"/icon-192.png?v=20261009b",type:"image/png",sizes:"192x192"}],shortcut:"/icon.svg?v=20261009b",apple:"/apple-touch-icon.png?v=20261009b"},
};

export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#ffffff"};

// Nonce-bearing HTML must be rendered for each request (Next CSP contract).
export const dynamic="force-dynamic";

export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en-IN" className={jakarta.variable}><body><PersistentShell>{children}</PersistentShell></body></html>;
}
