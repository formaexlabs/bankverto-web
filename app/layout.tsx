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
import OptionalAnalytics from "./components/OptionalAnalytics";
import {PUBLIC_SITE_ORIGIN, PUBLIC_OG_IMAGE, HOME_TITLE} from "@/lib/seo";
import "./styles/workspace-clarity.css";
import "./styles/workspace-design.css";
import "./styles/system/shell.css";
import "./styles/system/components.css";
import "./styles/system/workflows.css";
import "./styles/system/public.css";
import "./styles/system/responsive.css";
import "./styles/india.css";
import "./styles/mobile-ledger.css";
import "./styles/device-viewport.css";
import "./styles/experience-polish.css";
import "./styles/experience-layout.css";
import "./styles/revamp-v2.css";
import "./styles/device-refinement.css";
import "./styles/ca-billing-refinement.css";
import "./styles/pricing-system.css";
import "./styles/icon-system.css";

// Keep ordinary UI weights on Medium; reserve Ultrabold for explicit display emphasis.
const neueCorp=localFont({
 src:[
  {path:"./fonts/pp-neue-corp-normal-medium.woff2",weight:"100 749",style:"normal"},
  {path:"./fonts/pp-neue-corp-normal-ultrabold.woff2",weight:"750 900",style:"normal"},
 ],
 display:"swap",variable:"--font-neue-corp",adjustFontFallback:"Arial",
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
 icons:{icon:[{url:"/icon.svg?v=20261009b",type:"image/svg+xml"},{url:"/icon-192.png?v=20261009b",type:"image/png",sizes:"192x192"}],shortcut:"/icon.svg?v=20261009b",apple:"/apple-touch-icon.png?v=20261009b"},
};

export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#ffffff"};

// Nonce-bearing HTML must be rendered for each request (Next CSP contract).
export const dynamic="force-dynamic";

export default function RootLayout({children}:{children:React.ReactNode}){
 const designPreview=process.env.VERCEL_ENV==='preview'&&process.env.BANKVERTO_DESIGN_PREVIEW==='1';
 return <html lang="en-IN" className={neueCorp.variable}><body>{designPreview&&<aside role="note" className="status warn">Design-only preview · No customer data, account access or payments.</aside>}<PersistentShell>{children}</PersistentShell>{!designPreview&&<OptionalAnalytics/>}</body></html>;
}
