"use client";

import {useEffect,useRef,useState} from "react";
import {usePathname,useSearchParams} from "next/navigation";

export default function RouteProgress(){
 const pathname=usePathname();
 const searchParams=useSearchParams();
 const routeKey=pathname+"?"+searchParams.toString();
 const [active,setActive]=useState(false);
 const [complete,setComplete]=useState(false);
 const lastRoute=useRef(routeKey);
 const timeout=useRef<number|undefined>(undefined);

 useEffect(()=>{
  const begin=(event:MouseEvent)=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const node=(event.target as Element|null)?.closest?.("a[href]") as HTMLAnchorElement|null;
   if(!node||node.target==="_blank"||node.hasAttribute("download"))return;
   const next=new URL(node.href,window.location.href);
   if(next.origin!==window.location.origin)return;
   if(next.pathname===window.location.pathname&&next.search===window.location.search)return;
   window.clearTimeout(timeout.current);
   setComplete(false);
   setActive(true);
   timeout.current=window.setTimeout(()=>{setActive(false);setComplete(false)},3500);
  };
  const history=()=>{
   window.clearTimeout(timeout.current);
   setComplete(false);
   setActive(true);
   timeout.current=window.setTimeout(()=>setActive(false),1800);
  };
  document.addEventListener("click",begin,true);
  window.addEventListener("popstate",history);
  return()=>{
   document.removeEventListener("click",begin,true);
   window.removeEventListener("popstate",history);
   window.clearTimeout(timeout.current);
  };
 },[]);

 useEffect(()=>{
  if(lastRoute.current===routeKey)return;
  lastRoute.current=routeKey;
  if(!active)return;
  const frame=window.requestAnimationFrame(()=>{
   setComplete(true);
   window.clearTimeout(timeout.current);
   timeout.current=window.setTimeout(()=>{setActive(false);setComplete(false)},170);
  });
  return()=>window.cancelAnimationFrame(frame);
 },[routeKey,active]);

 return <div className={`route-progress ${active?"is-active":""} ${complete?"is-complete":""}`} aria-hidden="true"><span/></div>;
}
