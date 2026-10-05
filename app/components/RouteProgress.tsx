"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import {usePathname,useSearchParams} from "next/navigation";

export default function RouteProgress(){
 const pathname=usePathname();
 const searchParams=useSearchParams();
 const routeKey=pathname+"?"+searchParams.toString();
 const [active,setActive]=useState(false);
 const [complete,setComplete]=useState(false);
 const lastRoute=useRef(routeKey);
 const pending=useRef(new Set<string>());
 const started=useRef(false);
 const timeout=useRef<number|undefined>(undefined);
 const frame=useRef<number|undefined>(undefined);

 const finish=useCallback(()=>{
  if(!started.current||pending.current.size)return;
  window.cancelAnimationFrame(frame.current||0);
  frame.current=window.requestAnimationFrame(()=>{
   if(pending.current.size)return;
   setComplete(true);
   window.clearTimeout(timeout.current);
   timeout.current=window.setTimeout(()=>{
    started.current=false;setActive(false);setComplete(false);
   },160);
  });
 },[]);

 useEffect(()=>{
  const begin=()=>{
   window.clearTimeout(timeout.current);
   window.cancelAnimationFrame(frame.current||0);
   started.current=true;setComplete(false);setActive(true);
   // A canceled/failed navigation must not strand the visual indicator.
   // This timeout never changes document or processing state.
   timeout.current=window.setTimeout(()=>{
    started.current=false;setActive(false);setComplete(false);
   },12000);
  };
  const click=(event:MouseEvent)=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const node=(event.target as Element|null)?.closest?.("a[href]") as HTMLAnchorElement|null;
   if(!node||node.target==="_blank"||node.hasAttribute("download"))return;
   const next=new URL(node.href,window.location.href);
   if(next.origin!==window.location.origin||next.pathname===window.location.pathname&&next.search===window.location.search)return;
   begin();
  };
  const submit=(event:SubmitEvent)=>{
   const form=event.target;
   if(event.defaultPrevented||!(form instanceof HTMLFormElement)||form.method.toLowerCase()!=="get"||form.target==="_blank")return;
   if(new URL(form.action,window.location.href).origin===window.location.origin)begin();
  };
  const history=()=>{
   if(window.location.pathname+"?"+window.location.search.slice(1)!==lastRoute.current)begin();
  };
  const loading=(event:Event)=>{
   const detail=(event as CustomEvent<{id:string;loading:boolean}>).detail;
   if(!detail?.id)return;
   if(detail.loading){pending.current.add(detail.id);begin()}
   else{pending.current.delete(detail.id);finish()}
  };
  document.addEventListener("click",click,true);
  document.addEventListener("submit",submit,true);
  document.addEventListener("bankverto:route-loading",loading);
  window.addEventListener("popstate",history);
  return()=>{
   document.removeEventListener("click",click,true);
   document.removeEventListener("submit",submit,true);
   document.removeEventListener("bankverto:route-loading",loading);
   window.removeEventListener("popstate",history);
   window.clearTimeout(timeout.current);
   window.cancelAnimationFrame(frame.current||0);
  };
 },[finish]);

 useEffect(()=>{
  if(lastRoute.current===routeKey)return;
  lastRoute.current=routeKey;
  finish();
 },[routeKey,finish]);

 return <div className={`route-progress ${active?"is-active":""} ${complete?"is-complete":""}`} aria-hidden="true"><span/></div>;
}
