import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/pricing",
 title:"Bankverto Plans & Pricing | Personal and CA",
 description:"Compare Bankverto Personal and CA workspace plans, monthly and annual pricing, upload and page allowances, and the features included in each plan.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
