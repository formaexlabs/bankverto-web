'use client';

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

export default function SignupPage() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(false);

  async function submit(e:React.FormEvent){
    e.preventDefault(); setLoading(true); setError(""); setMessage("");
    const supabase=createClient();
    const {data,error}=await supabase.auth.signUp({
      email,password,
      options:{emailRedirectTo: window.location.origin + "/dashboard"}
    });
    if(error) setError(error.message);
    else if(data.session) window.location.href="/dashboard";
    else setMessage("Account created. Check your email to verify your address, then sign in.");
    setLoading(false);
  }

  return <main className="shell" style={{maxWidth:620}}>
    <nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><Link href="/login">Sign in</Link></nav>
    <div className="card" style={{marginTop:70}}>
      <div className="eyebrow">Create your workspace</div><h1 style={{fontSize:52,letterSpacing:"-.06em"}}>Get started.</h1>
      <p className="muted">Create a Bankverto account. Your Personal Finance workspace starts on the Free plan.</p>
      <form onSubmit={submit} className="grid" style={{marginTop:24}}>
        <label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>Password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        <p className="muted" style={{fontSize:13}}>By creating an account, you agree to the <Link href="/terms">Terms</Link> and acknowledge the <Link href="/privacy">Privacy Policy</Link>.</p>
        {error&&<div className="status warn">{error}</div>}{message&&<div className="status ok">{message}</div>}
        <button disabled={loading} className="btn primary" type="submit">{loading?"Creating…":"Create account"}</button>
      </form>
    </div>
  </main>;
}