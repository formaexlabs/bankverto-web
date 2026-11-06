"use client";
import {useEffect,useRef,useState} from "react";
import styles from "./BenefitReveal.module.css";

type Tone="paper"|"dark"|"warm";
type Scale="section"|"display";
type Align="start"|"center";

/** An editorial heading inside the section it introduces, never a floating card. */
export default function BenefitReveal({text,tone="paper",scale="section",align="start",id,label}:{
 text:string;tone?:Tone;scale?:Scale;align?:Align;id?:string;label?:string;
}){
 const headingRef=useRef<HTMLHeadingElement|null>(null);
 const [enhanced,setEnhanced]=useState(false);
 const [revealed,setRevealed]=useState(false);
 useEffect(()=>{
  const node=headingRef.current;
  if(!node||typeof IntersectionObserver==="undefined"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){
    setRevealed(true);
    observer.disconnect();
   }
  },{threshold:.15,rootMargin:"0px 0px -8% 0px"});
  observer.observe(node);
  setEnhanced(true);
  return()=>observer.disconnect();
 },[]);
 const words=text.trim().split(/\s+/);
 return <div className={[styles.reveal,styles[tone],styles[scale],styles[align]].join(" ")} data-enhanced={enhanced} data-revealed={revealed}>
  {label&&<span className={styles.kicker}><span className={styles.rule} aria-hidden="true"/>{label}</span>}
  <h2 id={id} ref={headingRef} className={styles.heading} aria-label={text}>
   {words.map((word,index)=><span key={index} className={styles.word} aria-hidden="true" style={{transitionDelay:revealed?Math.min(index*55,660)+"ms":"0ms"}}>{word}</span>)}
  </h2>
 </div>;
}
