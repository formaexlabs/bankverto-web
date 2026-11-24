"use client";
import ActionIcon from '@/app/components/ActionIcon';
import {useEffect,useId,useRef,useState,type ReactNode} from "react";

/** Shared scroll region: remeasure replaced tables and expose column navigation only on overflow. */
export default function TableFrame({children,className="table-wrap",label="Financial records"}:{children:ReactNode;className?:string;label?:string}){
 const cueId=useId(),viewportId=useId();
 const viewport=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState({overflow:false,atStart:true,atEnd:true});
 const {overflow,atStart,atEnd}=position;
 useEffect(()=>{
  const element=viewport.current;
  if(!element)return;
  let frame=0,observed:HTMLTableElement|null=null;
  const measure=()=>{
   frame=0;
   const maximum=Math.max(0,element.scrollWidth-element.clientWidth);
   const next={overflow:maximum>1,atStart:element.scrollLeft<=1,atEnd:element.scrollLeft>=maximum-1};
   setPosition(previous=>previous.overflow===next.overflow&&previous.atStart===next.atStart&&previous.atEnd===next.atEnd?previous:next);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
  const observer=new ResizeObserver(schedule);
  observer.observe(element);
  const observeTable=()=>{
   const current=element.querySelector("table");
   if(current!==observed){if(observed)observer.unobserve(observed);observed=current;if(current)observer.observe(current)}
   schedule();
  };
  const mutations=new MutationObserver(observeTable);
  mutations.observe(element,{childList:true,subtree:true});
  element.addEventListener("scroll",schedule,{passive:true});
  observeTable();
  return()=>{observer.disconnect();mutations.disconnect();element.removeEventListener("scroll",schedule);if(frame)cancelAnimationFrame(frame)};
 },[]);
 function move(direction:-1|1){
  const element=viewport.current;
  if(!element)return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollBy({left:direction*Math.max(160,element.clientWidth*.75),behavior:reduced?"instant":"smooth"});
 }
 return <div className="data-table-frame" data-overflow={overflow}>
  <div id={viewportId} className={className} ref={viewport} role="region" aria-label={label} aria-describedby={overflow?cueId:undefined} tabIndex={overflow?0:undefined}>{children}</div>
  {overflow&&<div className="table-scroll-cue"><span id={cueId}>More columns available. Scroll or use the column controls.</span><div className="table-scroll-actions" role="group" aria-label={label+" column navigation"}><button type="button" aria-label="Scroll columns left" aria-controls={viewportId} aria-disabled={atStart} onClick={()=>{if(!atStart)move(-1)}}><span className="table-scroll-prev"><ActionIcon name="scroll"/></span></button><button type="button" aria-label="Scroll columns right" aria-controls={viewportId} aria-disabled={atEnd} onClick={()=>{if(!atEnd)move(1)}}><ActionIcon name="scroll"/></button></div></div>}
 </div>;
}
