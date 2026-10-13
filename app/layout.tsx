import type {Metadata,Viewport} from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./styles/marketing-auth.css";
import "./styles/product-core-1.css";
import "./styles/product-core-2.css";
import "./styles/product-core-3.css";
import "./styles/ca-workflows.css";
import "./styles/statement-footer.css";
import "./styles/responsive-1180.css";
import "./styles/responsive-920.css";
import "./styles/responsive-660.css";
import "./styles/responsive-global.css";
import "./styles/route-refinements.css";
import "./styles/mobile-hardening.css";
import "./styles/typography-motion.css";
import "./styles/ca-workspace-layout.css";
import "./styles/review-planning.css";
import PersistentShell from "./components/PersistentShell";
import {PUBLIC_SITE_ORIGIN, PUBLIC_OG_IMAGE} from "@/lib/seo";
import "./styles/workspace-clarity.css";
import "./styles/workspace-design.css";
import "./styles/system/shell.css";
import "./styles/system/components.css";
import "./styles/system/workflows.css";
import "./styles/system/public.css";
import "./styles/system/responsive.css";
import "./styles/india.css";

const jakarta=localFont({src:"./fonts/plus-jakarta-sans.woff2",weight:"200 800",display:"swap",variable:"--font-jakarta",adjustFontFallback:"Arial"});
const editorial=localFont({src:[{path:"./fonts/instrument-serif.woff2",weight:"400",style:"normal"},{path:"./fonts/instrument-serif-italic.woff2",weight:"400",style:"italic"}],display:"swap",variable:"--font-editorial",adjustFontFallback:"Times New Roman",preload:false});

export const metadata:Metadata={
 metadataBase:new URL(PUBLIC_SITE_ORIGIN),
 applicationName:"Bankverto",
 title:"Bankverto | Financial data, made reviewable",
 description:"Review Indian bank statements, UPI transactions and April–March financial records in Personal and CA workspaces. Export checked records to CSV, Excel and supported accounting formats.",
 openGraph:{
  type:"website",locale:"en_IN",siteName:"Bankverto",
  images:[{url:PUBLIC_OG_IMAGE,width:1200,height:630,alt:"Bankverto — financial records, made reviewable"}],
 },
 twitter:{card:"summary_large_image",images:[PUBLIC_OG_IMAGE]},
 icons:{icon:[{url:"/icon.svg?v=20261009b",type:"image/svg+xml"},{url:"/icon-192.png?v=20261009b",type:"image/png",sizes:"192x192"}],shortcut:"/icon.svg?v=20261009b",apple:"/apple-touch-icon.png?v=20261009b"},
};

export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#f8f8f5"};

export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en-IN" className={`${jakarta.variable} ${editorial.variable}`}><body><PersistentShell>{children}</PersistentShell></body></html>;
}
