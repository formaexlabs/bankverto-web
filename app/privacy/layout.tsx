import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/privacy",
 title:"Privacy Policy | Bankverto",
 description:"Learn how Bankverto handles bank statements, financial records, external AI enrichment, data sharing, retention, deletion and privacy requests.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
