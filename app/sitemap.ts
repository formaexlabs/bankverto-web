import type { MetadataRoute } from "next";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

/** Only the 7 canonical public routes belong in the search sitemap. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { path: "/", lastModified: new Date("2027-01-02T00:00:00.000Z"), changeFrequency: "weekly" as const, priority: 1.0 },
    { path: "/ca", lastModified: new Date("2027-01-02T00:00:00.000Z"), changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/personal", lastModified: new Date("2027-01-02T00:00:00.000Z"), changeFrequency: "weekly" as const, priority: 0.9 },
    { path: "/pricing", lastModified: new Date("2027-01-02T00:00:00.000Z"), changeFrequency: "weekly" as const, priority: 0.85 },
    { path: "/security", lastModified: new Date("2026-12-31T00:00:00.000Z"), changeFrequency: "monthly" as const, priority: 0.5 },
    { path: "/privacy", lastModified: new Date("2026-12-31T00:00:00.000Z"), changeFrequency: "monthly" as const, priority: 0.2 },
    { path: "/terms", lastModified: new Date("2026-12-31T00:00:00.000Z"), changeFrequency: "monthly" as const, priority: 0.2 },
  ].map(({ path, ...meta }) => ({ url: PUBLIC_SITE_ORIGIN + path, ...meta }));
}
