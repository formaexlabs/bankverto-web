import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata={...publicPageMetadata({
 path:"/cookies",
 title:"Cookie Policy | Bankverto",
 description:"See how Bankverto uses necessary cookies and browser storage for secure sign-in, workspaces, uploads and exports. No optional advertising cookies.",
}),robots:{index:false,follow:true}};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
