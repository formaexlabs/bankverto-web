'use client';

import { useEffect } from "react";
import Link from "next/link";
import Brand from "./components/Brand";

export default function ErrorPage({error,reset}:{error:Error&{digest?:string};reset:()=>void}){
 useEffect(()=>{console.error(error)},[error]);
 return <main className="shell" style={{maxWidth:760}}>
  <nav className="nav" aria-label="Error page navigation"><Brand/></nav>
  <div className="card" style={{marginTop:80,textAlign:"center"}}>
   <div className="eyebrow">Something went wrong</div>
   <h1 style={{fontSize:48}}>We couldn&apos;t load this page.</h1>
   <p className="muted">Your data is not changed by refreshing this page.</p>
   <div style={{display:"flex",justifyContent:"center",gap:10,marginTop:24}}><button className="btn primary" onClick={reset}>Try again</button><Link className="btn" href="/">Go home</Link></div>
  </div>
 </main>;
}
