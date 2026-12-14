import type { MetadataRoute } from "next";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

/** Only the 7 canonical public routes belong in the search sitemap. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-14T00:00:00.000Z");
  return [
    { path: "/", changeFrequency: "weekly" as const, priority: 1.0 },
    { path: "/ca", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/personal", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/pricing", changeFrequency: "weekly" as const, priority: 0.85 },
    { path: "/security", changeFrequency: "monthly" as const, priority: 0.5 },
    { path: "/privacy", changeFrequency: "monthly" as const, priority: 0.2 },
    { path: "/terms", changeFrequency: "monthly" as const, priority: 0.2 },
  ].map(({ path, ...meta }) => ({ url: PUBLIC_SITE_ORIGIN + path, lastModified, ...meta }));
}
