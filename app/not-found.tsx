import Link from "next/link";
import Brand from "./components/Brand";

export default function NotFound(){return <main className="shell" style={{maxWidth:760}}><nav className="nav"><Brand/></nav><div className="card" style={{marginTop:80,textAlign:"center"}}><div className="eyebrow">404</div><h1 style={{fontSize:56}}>Page not found.</h1><p className="muted">The page may have moved, or the address may be incorrect.</p><div style={{display:"flex",justifyContent:"center",gap:10,marginTop:24}}><Link className="btn primary" href="/">Home</Link><Link className="btn" href="/dashboard">Dashboard</Link></div></div></main>}
