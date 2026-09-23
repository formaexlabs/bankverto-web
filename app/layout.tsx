import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata={title:"Bankverto — Bank statements, made usable",description:"Securely turn bank statements into structured, reviewable financial data."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}