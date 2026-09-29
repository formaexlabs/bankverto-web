import type { Metadata, Viewport } from "next";
import "./globals.css";

const faviconUrl="/bankverto-favicon.png?v=20260929";

export const metadata: Metadata={
  title:"Bankverto — Financial data, made reviewable",
  description:"Securely turn bank statements into structured, reviewable financial data.",
  icons:{
    icon:[{url:faviconUrl,type:"image/png",sizes:"192x192"}],
    shortcut:faviconUrl,
    apple:[{url:faviconUrl,type:"image/png",sizes:"192x192"}],
  },
};
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#f6f5f1"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
