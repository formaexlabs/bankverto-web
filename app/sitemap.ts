import {statementImportGuides} from '@/lib/statement-import-guides';
import {bankConverterGuides} from '@/lib/bank-converter-guides';
import type {MetadataRoute} from "next";
import {aiMoneyAssistant, subscriptionTracker} from "@/lib/personal-finance-topics";
import {statementConversionGuides} from "@/lib/statement-conversion-guides";
import {publicProductPages} from '@/lib/public-product-pages';
import {PUBLIC_SITE_ORIGIN} from "@/lib/seo";

/** Only real, public, indexable routes belong in search sitemaps.
 * Avoid fabricated lastModified dates and preview deployment origins. */
export default function sitemap():MetadataRoute.Sitemap{
 return [
  {path:"/",changeFrequency:"weekly" as const,priority:1},
  {path:"/features",changeFrequency:"weekly" as const,priority:0.9},
  ...publicProductPages.map(page=>({path:"/"+page.slug,changeFrequency:"monthly" as const,priority:0.8})),
  ...[subscriptionTracker, aiMoneyAssistant].map(({path})=>({path,changeFrequency:"monthly" as const,priority:0.8})),
  ...statementConversionGuides.map(({path})=>({path,changeFrequency:"monthly" as const,priority:0.8})),
  {path:"/converters",changeFrequency:"monthly" as const,priority:0.8},
  ...bankConverterGuides.map(g=>({path:"/converters/"+g.slug,changeFrequency:"monthly" as const,priority:0.7})),
  ...statementImportGuides.map(g=>({path:"/guides/"+g.slug,changeFrequency:"monthly" as const,priority:0.7})),
  {path:"/pricing",changeFrequency:"weekly" as const,priority:0.9},
  {path:"/terms",changeFrequency:"monthly" as const,priority:0.3},
  {path:"/privacy",changeFrequency:"monthly" as const,priority:0.3},
  {path:"/support",changeFrequency:"monthly" as const,priority:0.6},
  {path:"/contact",changeFrequency:"monthly" as const,priority:0.6},
 ].map(({path,...meta})=>({url:PUBLIC_SITE_ORIGIN+path,...meta}));
}
