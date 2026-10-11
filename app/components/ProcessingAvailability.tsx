"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
export default function ProcessingAvailability(){
 const [ready,setReady]=useState<boolean|null>(null);
 useEffect(()=>{const controller=new AbortController();fetch('/api/processing-readiness',{signal:controller.signal,cache:'no-store'}).then(async response=>{if(!response.ok)return;const result=await response.json();if(!controller.signal.aborted&&typeof result?.ready==='boolean')setReady(result.ready)}).catch(()=>{});return()=>controller.abort()},[]);
 if(ready!==false)return null;
 return <p className="muted processing-availability-note" role="status">Statement processing is temporarily unavailable. Existing records remain accessible. <Link href="/privacy">Processing & privacy details</Link>.</p>;
}
