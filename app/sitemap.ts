import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap{const base=process.env.NEXT_PUBLIC_APP_URL||"https://bankverto.vercel.app";return ["/","/pricing","/terms","/privacy","/refunds","/cookies","/support"].map(path=>({url:base.replace(/\/$/,"")+path}));}
