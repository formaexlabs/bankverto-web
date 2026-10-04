import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots{return {rules:{userAgent:"*",allow:"/",disallow:["/api/","/auth/","/login","/signup","/reset-password","/forgot-password"]},sitemap:(process.env.NEXT_PUBLIC_APP_URL||"https://bankverto.vercel.app").replace(/\/$/,"")+"/sitemap.xml"};}
