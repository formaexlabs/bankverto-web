import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/terms",
 title:"Terms & Conditions | Bankverto",
 description:"Read Bankverto's terms for statement uploads, account access, usage allowances, payment, cancellation and consumer rights.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
