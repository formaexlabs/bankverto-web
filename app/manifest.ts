import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest{return {
 name:"Bankverto",
 short_name:"Bankverto",
 description:"Turn bank statements into structured, reviewable financial data.",
 start_url:"/",
 display:"standalone",
 background_color:"#f8f8f5",
 theme_color:"#f8f8f5",
 icons:[{src:"/icon.svg?v=20261009",sizes:"any",type:"image/svg+xml"},{src:"/icon-192.png",sizes:"192x192",type:"image/png"},{src:"/icon-512.png",sizes:"512x512",type:"image/png"}],
};}
