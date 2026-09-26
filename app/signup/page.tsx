'use client';
import {useState} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/browser";
import Brand from '../components/Brand';

export default function SignupPage(){
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [error,setError]=useState("");const [message,setMessage]=useState("");const [loading,setLoading]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setLoading(true);setError("");setMessage("");const supabase=createClient();const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+"/auth/callback?next=/workspaces"}});if(error)setError(error.message);else if(data.session)window.location.href="/workspaces";else setMessage("Account created. Check your email to verify your address and open your workspaces.");setLoading(false);}
 return <main className="auth-shell">
  <section className="auth-aside"><div><Brand className="auth-brand"/><h1>Your statements. Structured.</h1><p>Start with a free Personal Finance workspace. All user-facing features are included; non-admin accounts receive five uploads per calendar month.</p></div><div className="auth-proof"><div>PDF · CSV · JPG / PNG</div><div>Private storage + scoped access</div><div>CA Workspace included</div></div></section>
  <section className="auth-form"><div className="auth-card"><div className="eyebrow">Create your workspace</div><h1>Get started.</h1><p className="muted">Create your Bankverto account and begin converting statements.</p><form onSubmit={submit} className="grid"><label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><p className="muted" style={{fontSize:13}}>By creating an account, you agree to the <Link href="/terms">Terms</Link> and acknowledge the <Link href="/privacy">Privacy Policy</Link>.</p>{error&&<div className="status warn">{error}</div>}{message&&<div className="status ok">{message}</div>}<button disabled={loading} className="btn primary" type="submit">{loading?"Creating…":"Create account ↗"}</button></form><p className="muted" style={{marginTop:24}}>Already have an account? <Link href="/login">Sign in</Link></p></div></section>
 </main>;
}
