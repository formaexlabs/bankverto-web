import type {Metadata,Viewport} from "next";
import MotionProvider from "../components/MotionProvider";
import localFont from "next/font/local";
import "./styles/tokens.css";
import "./styles/base.css";
import OptionalAnalytics from "./components/OptionalAnalytics";
import {PUBLIC_SITE_ORIGIN, PUBLIC_OG_IMAGE, HOME_TITLE} from "@/lib/seo";

// Keep ordinary UI weights on Medium; reserve Ultrabold for explicit display emphasis.
const neueCorp=localFont({
 src:[
  {path:"./fonts/pp-neue-corp-normal-medium.woff2",weight:"100 749",style:"normal"},
  {path:"./fonts/pp-neue-corp-normal-ultrabold.woff2",weight:"750 900",style:"normal"},
 ],
 display:"swap",variable:"--font-neue-corp",adjustFontFallback:"Arial",
});


// Public-site display and body faces (scoped to .bv2 in public-v2.css).
const barlow=localFont({
 src:[{path:"./fonts/barlow-condensed-800.woff2",weight:"800",style:"normal"},{path:"./fonts/barlow-condensed-900.woff2",weight:"900",style:"normal"}],
 display:"swap",variable:"--font-barlow",fallback:["Arial Narrow","Arial","sans-serif"],
});
const dmSans=localFont({
 src:[{path:"./fonts/dm-sans-variable.woff2",weight:"100 1000",style:"normal"}],
 display:"swap",variable:"--font-dm-sans",adjustFontFallback:"Arial",
});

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
 icons:{icon:[{url:"/icon-192.png?v=20261009b",type:"image/png",sizes:"192x192"},{url:"/icon.svg?v=20261009b",type:"image/svg+xml"}],shortcut:"/icon-192.png?v=20261009b",apple:"/apple-touch-icon.png?v=20261009b"},
};

export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#ffffff"};

// Nonce-bearing HTML must be rendered for each request (Next CSP contract).
export const dynamic="force-dynamic";

export default function RootLayout({children}:{children:React.ReactNode}){
 const designPreview=process.env.VERCEL_ENV==='preview'&&process.env.BANKVERTO_DESIGN_PREVIEW==='1';
 return <html lang="en-IN" className={`${neueCorp.variable} ${barlow.variable} ${dmSans.variable}`}><body>{designPreview&&<aside role="note" className="status warn">Design-only preview · No customer data, account access or payments.</aside>}<MotionProvider>{children}</MotionProvider>{!designPreview&&<OptionalAnalytics/>}</body></html>;
}
