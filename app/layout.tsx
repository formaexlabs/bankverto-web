import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata={
  title:"Bankverto — Financial data, made reviewable",
  description:"Securely turn bank statements into structured, reviewable financial data.",
  icons:{
    icon:[{url:"/bankverto-mark-v3.svg",type:"image/svg+xml",sizes:"any"}],
    shortcut:"/bankverto-mark-v3.svg",
  },
};
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#f6f5f1"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
