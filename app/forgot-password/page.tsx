'use client';

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import Brand from "../components/Brand";
import AuthLegalLinks from "../components/AuthLegalLinks";

export default function ForgotPasswordPage(){
 const [email,setEmail]=useState(""); const [error,setError]=useState(""); const [message,setMessage]=useState(""); const [loading,setLoading]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setLoading(true);setError("");setMessage("");
  try{
   const {error}=await createClient().auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+"/auth/callback?next=/reset-password"});
   if(error)setError(error.status===429?"Too many reset attempts. Please wait before trying again.":"Password recovery could not be started. Please try again.");
   else setMessage("If an account exists for that email, a password-reset link has been sent.");
  }catch{setError("Could not connect. Please try again.")}finally{setLoading(false)}
 }
 return <main className="shell account-page"><nav className="nav"><Brand/><Link href="/login">Back to sign in</Link></nav>
 <div className="card recovery-form"><h1>Reset your password.</h1><p className="muted">Enter the email associated with your Bankverto account.</p>
 <form onSubmit={submit} className="form-stack" aria-busy={loading}><label>Email<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} disabled={loading}/></label>{error&&<div className="status warn" role="alert">{error}</div>}{message&&<div className="status ok" role="status">{message}</div>}<button disabled={loading} className="btn primary" type="submit">{loading?"Sending…":"Send reset link"}</button></form><AuthLegalLinks/></div></main>;
}

