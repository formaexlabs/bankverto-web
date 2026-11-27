import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata={...publicPageMetadata({
 path:"/policies",
 title:"Bankverto Policies | Terms, Privacy & Customer Care",
 description:"Find Bankverto service terms, privacy and cookie policies, refund and cancellation information, customer care contacts, and your policy agreement.",
}),robots:{index:false,follow:true}};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
