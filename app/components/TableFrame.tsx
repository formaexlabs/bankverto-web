"use client";
import ActionIcon from '@/app/components/ActionIcon';


import {useEffect,useId,useRef,useState,type ReactNode} from "react";

/** One scroll region for wide records, with a cue only when columns overflow. */
export default function TableFrame({children,className="table-wrap",label="Financial records"}:{children:ReactNode;className?:string;label?:string}){
 const cueId=useId();
 const viewport=useRef<HTMLDivElement>(null);
 const [overflow,setOverflow]=useState(false);
 useEffect(()=>{
  const element=viewport.current;
  if(!element)return;
  const measure=()=>setOverflow(element.scrollWidth>element.clientWidth+1);
  const observer=new ResizeObserver(measure);
  observer.observe(element);
  const table=element.querySelector("table");
  if(table)observer.observe(table);
  measure();
  return()=>observer.disconnect();
 },[]);
 return <div className="data-table-frame" data-overflow={overflow}>
  <div className={className} ref={viewport} role="region" aria-label={label} aria-describedby={overflow?cueId:undefined} tabIndex={overflow?0:undefined}>{children}</div>
  <p className="table-scroll-cue" id={cueId}>Scroll to see more columns <span><ActionIcon name="scroll"/></span></p>
 </div>;
}
