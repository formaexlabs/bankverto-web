import type {MetadataRoute} from "next";
import {PUBLIC_SITE_ORIGIN} from "@/lib/seo";

/** Only the 7 canonical public routes and retiring redirect paths may be crawled.
 * Private application, auth, and API paths are disallowed and also protected by server-side auth + noindex. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/ca", "/personal", "/pricing", "/security", "/privacy", "/terms"],
      disallow: [
        "/api/",
        "/auth/",
        "/dashboard",
        "/upload",
        "/overview",
        "/transactions",
        "/accounts",
        "/subscriptions",
        "/settings",
        "/billing",
        "/workspaces",
        "/admin",
        "/ca/clients",
        "/ca/documents",
        "/ca/ledger",
        "/ca/review",
        "/ca/rules",
        "/ca/invoices",
        "/ca/reconciliation",
        "/ca/reports",
        "/ca/settings",
        "/ca/billing",
        "/ca/upgrade",
        "/ca/upload",
        "/ca/tally",
        "/ca/audit",
        "/ca/books",
        "/ca/support",
        "/login",
        "/signup",
        "/forgot-password",
        "/reset-password",
        "/statements",
        "/upgrade",
        "/analytics",
        "/budgets",
        "/plan",
        "/reports",
        "/assistant",
        "/merchant-memory",
      ],
    },
    sitemap: `${PUBLIC_SITE_ORIGIN}/sitemap.xml`,
  };
}
