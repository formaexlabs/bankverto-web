import type {MetadataRoute} from "next";
import {PUBLIC_SITE_ORIGIN} from "@/lib/seo";

/** Public policies, product pages and the sitemap may be indexed.
 * Private routes have additional server-side auth and noindex protections.
 * Do not enumerate the owner-only /admin route in public robots.txt. */
export default function robots():MetadataRoute.Robots{
 return {
  rules:{
   userAgent:"*",
   allow:"/",
   disallow:[
    "/api/","/auth/","/login","/signup","/reset-password","/forgot-password",
    "/dashboard","/accounts","/workspaces","/statements","/transactions","/overview","/upgrade",
    "/analytics","/upload","/billing","/ca/","/budgets","/plan","/reports",
    "/settings","/assistant","/subscriptions","/merchant-memory",
   ],
  },
  sitemap:`${PUBLIC_SITE_ORIGIN}/sitemap.xml`,
 };
}
