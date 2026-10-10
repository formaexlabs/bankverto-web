"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
export default function ProcessingAvailability(){
 const [ready,setReady]=useState(false),[checked,setChecked]=useState(false);
 useEffect(()=>{const controller=new AbortController();fetch('/api/processing-readiness',{signal:controller.signal,cache:'no-store'}).then(async r=>{if(r.ok)setReady((await r.json()).ready===true)}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setChecked(true)});return()=>controller.abort()},[]);
 if(ready)return null;
 return <p className="status warn" role="status">{checked?'New statement uploads and processing retries are paused while financial-data provider permissions are confirmed. Existing records remain available for review, export and deletion.':'Checking statement-processing availability…'}{' '}<Link href="/privacy">Processing & privacy details</Link>.</p>;
}
