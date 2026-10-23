'use client';
import ActionIcon from '@/app/components/ActionIcon';


import { useEffect } from "react";
import Link from "next/link";
import Brand from "./components/Brand";

export default function ErrorPage({error,reset}:{error:Error&{digest?:string};reset:()=>void}){
 useEffect(()=>{console.error(error)},[error]);
 return <main className="shell recovery-page"><nav className="nav" aria-label="Error page navigation"><Brand/></nav><section className="recovery-panel"><div className="recovery-code">Page unavailable</div><h1>Let’s try that again.</h1><p>We couldn’t finish loading this page. Refresh the view or return to your workspaces.</p><div className="recovery-actions"><button type="button" className="btn primary" onClick={reset}>Try again <ActionIcon name="external"/></button><Link className="btn" href="/workspaces">Your workspaces</Link><Link className="btn quiet" href="/support">Get help</Link></div></section></main>;
}
