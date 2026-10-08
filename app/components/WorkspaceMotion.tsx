"use client";

import {useEffect} from "react";
import {usePathname} from "next/navigation";

// Animate mounted content without hiding it, blocking navigation, or moving the
// layout. Late data and streamed panels receive the same bounded reveal.
export default function WorkspaceMotion(){
 const pathname=usePathname();
 useEffect(()=>{
  const root=document.getElementById("main-content");
  const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
  if(!root||preference.matches)return;
  const seen=new WeakSet<Element>();
  const animations=new Set<Animation>();
  let sequence=0;
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting)continue;
    observer.unobserve(entry.target);
    if(preference.matches)continue;
    const animation=entry.target.animate([
     {opacity:.75,transform:"translateY(10px)"},
     {opacity:1,transform:"translateY(0)"},
    ],{duration:320,delay:Math.min(sequence++%4,3)*35,easing:"cubic-bezier(.2,.75,.25,1)"});
    animations.add(animation);void animation.finished.then(()=>animations.delete(animation)).catch(()=>{});
   }
  },{threshold:.08});
  const scan=()=>root.querySelectorAll(".page-header,.topline,.section-head,.card,.practice-workload,.practice-attention,.access-panel,.overview-ingest,.settings-section").forEach(element=>{
   if(seen.has(element)||element.closest(".marketing-shell,.route-skeleton"))return;
   seen.add(element);observer.observe(element);
  });
  scan();
  let frame=0;
  const mutations=new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;scan()})});mutations.observe(root,{childList:true,subtree:true});
  const stop=()=>{if(preference.matches){observer.disconnect();animations.forEach(animation=>animation.cancel())}};
  preference.addEventListener("change",stop);
  return()=>{cancelAnimationFrame(frame);observer.disconnect();mutations.disconnect();preference.removeEventListener("change",stop);animations.forEach(animation=>animation.cancel())};
 },[pathname]);
 return null;
}
