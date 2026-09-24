'use client';

import { useEffect,useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

export default function SettingsPage(){
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState(""); const [message,setMessage]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(false); const [signingOut,setSigningOut]=useState(false);
 useEffect(()=>{createClient().auth.getUser().then(({data})=>setEmail(data.user?.email||""));},[]);
 async function updatePassword(e:React.FormEvent){e.preventDefault();setError("");setMessage("");if(password.length<8)return setError("Password must be at least 8 characters.");if(password!==confirm)return setError("Passwords do not match.");setLoading(true);const {error}=await createClient().auth.updateUser({password});if(error)setError(error.message);else{setPassword("");setConfirm("");setMessage("Password updated.");}setLoading(false);}
 async function signOut(){setSigningOut(true);const {error}=await createClient().auth.signOut();if(error){setError(error.message);setSigningOut(false);return}window.location.href="/";}
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:"flex",gap:10}}><Link className="btn" href="/dashboard">Dashboard</Link><button className="btn" disabled={signingOut} onClick={signOut}>{signingOut?"Signing out…":"Sign out"}</button></div></nav>
 <div style={{maxWidth:820,margin:"50px auto"}}><div className="eyebrow">Account</div><h1 style={{fontSize:52,letterSpacing:"-.06em"}}>Settings</h1>
 <section className="card" style={{marginTop:24}}><h2>Profile</h2><p className="muted">Signed-in email</p><strong>{email||"Loading…"}</strong></section>
 <section className="card" style={{marginTop:16}}><h2>Change password</h2><form onSubmit={updatePassword} className="grid" style={{marginTop:18}}><label>New password<input minLength={8} required type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input minLength={8} required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{error&&<div className="status warn">{error}</div>}{message&&<div className="status ok">{message}</div>}<button className="btn primary" disabled={loading}>{loading?"Updating…":"Update password"}</button></form></section>
 <section className="card" style={{marginTop:16}}><h2>Billing & plans</h2><p className="muted">Review your subscription and available plans.</p><div style={{display:"flex",gap:12,flexWrap:"wrap"}}><Link className="btn" href="/billing">Billing</Link><Link className="btn" href="/pricing">View plans</Link></div></section><section className="card" style={{marginTop:16}}><h2>Legal & privacy</h2><p className="muted">Review how Bankverto handles financial documents and account data.</p><div style={{display:"flex",gap:12,flexWrap:"wrap"}}><Link className="btn" href="/privacy">Privacy Policy</Link><Link className="btn" href="/terms">Terms of Service</Link></div></section>
 </div></main>;
}