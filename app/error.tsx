'use client';
import { useEffect } from "react";
import Link from "next/link";
import posthog from "posthog-js";
import Brand from "./components/Brand";

export default function ErrorPage({error,reset}:{error:Error&{digest?:string};reset:()=>void}){
 useEffect(()=>{posthog.captureException(error);console.error(error)},[error]);
 return <main className="shell recovery-page"><nav className="nav" aria-label="Error page navigation"><Brand/></nav><section className="recovery-panel"><div className="recovery-code">Page unavailable</div><h1>This page didn’t load.</h1><p>Try loading it again. If the problem continues, visit Help for the next steps.</p><div className="recovery-actions"><button type="button" className="btn primary" onClick={reset}>Reload this page</button><Link className="btn" href="/features">Explore features</Link><Link className="btn quiet" href="/support">Get help</Link></div></section></main>;
}
