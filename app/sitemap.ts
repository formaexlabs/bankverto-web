import type { MetadataRoute } from "next";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

/** Only the 7 canonical public routes belong in the search sitemap. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-05T00:00:00.000Z");
  return [
    { path: "/", changeFrequency: "weekly" as const, priority: 1 },
    { path: "/personal", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/ca", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/pricing", changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/security", changeFrequency: "monthly" as const, priority: 0.8 },
    { path: "/privacy", changeFrequency: "monthly" as const, priority: 0.6 },
    { path: "/terms", changeFrequency: "monthly" as const, priority: 0.6 },
  ].map(({ path, ...meta }) => ({ url: PUBLIC_SITE_ORIGIN + path, lastModified, ...meta }));
}
