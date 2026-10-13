import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/pricing",
 title:"Bankverto Plans & Pricing | Personal and CA",
 description:"Compare Bankverto Personal and CA workspace plans, monthly upload and page limits, and included features. Paid checkout is available only when enabled.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
