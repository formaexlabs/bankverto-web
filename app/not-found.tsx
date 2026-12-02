
import ActionIcon from '@/app/components/ActionIcon';
import Link from "next/link";
import Brand from "./components/Brand";
export default function NotFound(){return <main className="shell recovery-page"><nav className="nav" aria-label="Page not found navigation"><Brand/></nav><section className="recovery-panel"><div className="recovery-code">404 / Page not found</div><h1>{"We couldn't find that page."}</h1><p>Check the address, or head back to the home page.</p><div className="recovery-actions"><Link className="btn primary" href="/">Home <ActionIcon name="external"/></Link><Link className="btn" href="/pricing">See pricing</Link><Link className="btn quiet" href="/support">Get help</Link></div></section></main>}
