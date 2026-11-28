import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest{return {
 name:"BankVerto",
 short_name:"BankVerto",
 description:"Turn bank statements into structured, reviewable financial data.",
 start_url:"/",
 display:"standalone",
 background_color:"#f8f8f5",
 theme_color:"#f8f8f5",
 icons:[{src:"/icon-192.png?v=20261009b",sizes:"192x192",type:"image/png"},{src:"/icon-512.png?v=20261009b",sizes:"512x512",type:"image/png"},{src:"/icon.svg?v=20261009b",sizes:"any",type:"image/svg+xml"}],
};}
