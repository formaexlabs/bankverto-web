import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest{return {
  name:"Bankverto",
  short_name:"Bankverto",
  description:"Turn bank statements into structured, reviewable financial data.",
  start_url:"/",
  display:"standalone",
  background_color:"#f6f5f1",
  theme_color:"#f6f5f1",
  icons:[{src:"/bankverto-favicon.png?v=20260929-2",sizes:"48x48",type:"image/png"}],
};}
