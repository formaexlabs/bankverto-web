'use client';
import AppNav from '../components/AppNav';

import { useEffect,useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

export default function SettingsPage(){
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState(""); const [message,setMessage]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(false); const [signingOut,setSigningOut]=useState(false);
 useEffect(()=>{createClient().auth.getUser().then(({data})=>setEmail(data.user?.email||""));},[]);
 async function updatePassword(e:React.FormEvent){e.preventDefault();setError("");setMessage("");if(password.length<12)return setError("Password must be at least 12 characters.");if(password!==confirm)return setError("Passwords do not match.");setLoading(true);const {error}=await createClient().auth.updateUser({password});if(error)setError(error.message);else{setPassword("");setConfirm("");setMessage("Password updated.");}setLoading(false);}
 async function signOut(){setSigningOut(true);const {error}=await createClient().auth.signOut();if(error){setError(error.message);setSigningOut(false);return}window.location.href="/";}
 return <main className="shell dashboard"><AppNav />
 <div className="account-panel"><div className="eyebrow">Account / preferences</div><h1>Settings</h1><p className="muted">Manage your sign-in, account access, and documents across workspaces.</p>
 <section className="card" style={{marginTop:24}}><h2>Profile</h2><p className="muted">Signed-in email</p><strong>{email||"Loading…"}</strong></section>
 <section className="card" style={{marginTop:16}}><h2>Change password</h2><form onSubmit={updatePassword} className="grid" style={{marginTop:18}}><label>New password<input minLength={12} maxLength={128} required type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input minLength={12} maxLength={128} required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{error&&<div className="status warn">{error}</div>}{message&&<div className="status ok">{message}</div>}<button className="btn primary" disabled={loading}>{loading?"Updating…":"Update password"}</button></form></section>
 <section className="card" style={{marginTop:16}}><h2>Billing & plans</h2><p className="muted">Review your current access and available plans.</p><div className="account-links"><Link className="btn" href="/billing">Billing</Link><Link className="btn" href="/pricing">View plans</Link></div></section><section className="card" style={{marginTop:16}}><h2>Legal & privacy</h2><p className="muted">Review how Bankverto handles financial documents and account data.</p><div className="account-links"><Link className="btn" href="/support">Help & privacy requests</Link><Link className="btn" href="/cookies">Cookie Policy</Link><Link className="btn" href="/privacy">Privacy Policy</Link><Link className="btn" href="/terms">Terms of Service</Link></div></section>
 <section className="card" style={{marginTop:16}}><h2>Session</h2><p className="muted">Done working? Sign out of this device.</p><button className="btn" type="button" disabled={signingOut} onClick={signOut}>{signingOut?"Signing out…":"Sign out"}</button></section>
 </div></main>;
}
