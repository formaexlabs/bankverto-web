import "./PricingLegacyRules.css";
import "./PricingRules.css";
import type {Metadata} from "next";
import {publicPageMetadata} from "@/lib/seo";
export const metadata:Metadata=publicPageMetadata({
 path:"/pricing",
 title:"Pricing — Personal Finance & CA Plans | Bankverto",
 description:"Compare Bankverto Personal Finance and CA Workspace plans, monthly and annual pricing, upload and page allowances, and the features included in each plan.",
});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
