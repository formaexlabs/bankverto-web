import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest{return {name:"Bankverto",short_name:"Bankverto",description:"Turn bank statements into structured, reviewable financial data.",start_url:"/",display:"standalone",background_color:"#f3f0e8",theme_color:"#f3f0e8",icons:[{src:"/icon.svg",sizes:"any",type:"image/svg+xml"}]};}
