"use client";
import {useEffect,useRef,useState} from "react";
import styles from "./BenefitReveal.module.css";

type Tone="paper"|"dark"|"warm";
export default function BenefitReveal({text,tone="paper"}:{text:string;tone?:Tone}){
 const sectionRef=useRef<HTMLElement|null>(null);
 const [enhanced,setEnhanced]=useState(false);
 const [revealed,setRevealed]=useState(false);
 useEffect(()=>{
  const node=sectionRef.current;
  if(!node||typeof IntersectionObserver==="undefined"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){
    setRevealed(true);
    observer.disconnect();
   }
  },{threshold:.12,rootMargin:"0px 0px -8% 0px"});
  observer.observe(node);
  setEnhanced(true);
  return()=>observer.disconnect();
 },[]);
 const words=text.trim().split(/\s+/);
 return <section ref={sectionRef} className={styles.section+" "+styles[tone]} data-enhanced={enhanced} data-revealed={revealed} aria-label={text}>
  <h2 className={styles.heading} aria-label={text}>
   {words.map((word,index)=><span key={index} className={styles.word} aria-hidden="true" style={{transitionDelay:revealed?Math.min(index*55,660)+"ms":"0ms"}}>{word}</span>)}
  </h2>
 </section>;
}
