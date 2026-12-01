import type {MetadataRoute} from "next";
import {PUBLIC_SITE_ORIGIN} from "@/lib/seo";

/** Only real, public, indexable routes belong in search sitemaps.
 * Avoid fabricated lastModified dates and preview deployment origins. */
export default function sitemap():MetadataRoute.Sitemap{
 return [
  {path:"/",changeFrequency:"weekly" as const,priority:1},
  {path:"/personal",changeFrequency:"monthly" as const,priority:0.9},
  {path:"/ca",changeFrequency:"monthly" as const,priority:0.9},
  {path:"/pricing",changeFrequency:"weekly" as const,priority:0.9},
  {path:"/security",changeFrequency:"monthly" as const,priority:0.7},
  {path:"/privacy",changeFrequency:"monthly" as const,priority:0.6},
  {path:"/terms",changeFrequency:"monthly" as const,priority:0.6},
  {path:"/contact",changeFrequency:"monthly" as const,priority:0.6},
 ].map(({path,...meta})=>({url:PUBLIC_SITE_ORIGIN+path,...meta}));
}
