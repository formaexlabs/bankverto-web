import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/support",
 title:"Support & Privacy Requests | Bankverto",
 description:"Contact Bankverto for account help, correction and deletion requests, statement support, billing questions and consumer grievances.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
