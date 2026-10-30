import type {Metadata} from "next";

import ActionIcon from '@/app/components/ActionIcon';
import Link from "next/link";
import Brand from "./components/Brand";
export const metadata:Metadata={title:"Page not found | Bankverto",robots:{index:false}};

export default function NotFound(){return <main className="shell recovery-page"><nav className="nav" aria-label="Page not found navigation"><Brand/></nav><section className="recovery-panel"><div className="recovery-code">404 / A wrong turn</div><h1>This page isn’t here.</h1><p>The address may be incorrect or the page may have moved. Your workspaces are a good place to start.</p><div className="recovery-actions"><Link className="btn primary" href="/workspaces">Your workspaces <ActionIcon name="external"/></Link><Link className="btn" href="/">Home</Link><Link className="btn quiet" href="/support">Get help</Link></div></section></main>}
