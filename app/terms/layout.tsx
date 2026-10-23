import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/terms",
 title:"Terms & Software Licence (EULA) | Bankverto",
 description:"Read Bankverto's service terms and software licence, including account access, statement uploads, payments, cancellation and consumer rights.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
