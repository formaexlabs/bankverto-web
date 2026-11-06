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
 const fragments=text.trim().split(". ");
 // Copy has two thoughts. Keep the break intentional, including when it wraps on phones.
 const lines=fragments.length===2?[fragments[0]+".",fragments[1]]:[text];
 let wordIndex=0;
 return <div className={[styles.reveal,styles[tone],styles[scale],styles[align]].join(" ")} data-enhanced={enhanced} data-revealed={revealed}>
  {label&&<span className={styles.kicker}><span className={styles.rule} aria-hidden="true"/>{label}</span>}
  <h2 id={id} ref={headingRef} className={styles.heading} aria-label={text}>
   {lines.map((line,lineIndex)=><span className={styles.line} key={lineIndex}>
    {line.trim().split(/\s+/).map(word=>{const index=wordIndex++;return <span key={index} className={styles.word} aria-hidden="true" style={{transitionDelay:revealed?Math.min(index*55,660)+"ms":"0ms"}}>{word}</span>})}
   </span>)}
  </h2>
 </div>;
}
