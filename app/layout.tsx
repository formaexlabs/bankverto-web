import type {Metadata,Viewport} from "next";import "./globals.css";import PersistentShell from "./components/PersistentShell";
const faviconUrl="/favicon-bankverto-transparent.png";
export const metadata:Metadata={title:"Bankverto — Financial data, made reviewable",description:"Securely turn bank statements into structured, reviewable financial data.",icons:{icon:[{url:faviconUrl,type:"image/png",sizes:"48x48"}],shortcut:faviconUrl}};
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#e5e5e5"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><PersistentShell>{children}</PersistentShell></body></html>}