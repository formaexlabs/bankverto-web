'use client';

import { useEffect,useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import Brand from "../components/Brand";
import AuthLegalLinks from "../components/AuthLegalLinks";

export default function ResetPasswordPage(){
 const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState(""); const [error,setError]=useState(""); const [message,setMessage]=useState(""); const [ready,setReady]=useState(false); const [checking,setChecking]=useState(true); const [loading,setLoading]=useState(false);
 useEffect(()=>{let active=true;createClient().auth.getSession().then(({data,error})=>{if(active){setReady(!error&&!!data.session);if(error)setError('Your session could not be checked. Request a new recovery link.')}}).catch(()=>{if(active)setError('Could not check your recovery link. Please try again.');}).finally(()=>{if(active)setChecking(false)});return()=>{active=false}},[]);
 async function submit(e:React.FormEvent){e.preventDefault();setError("");setMessage("");if(password.length<8)return setError("Password must be at least 8 characters.");if(password!==confirm)return setError("Passwords do not match.");setLoading(true);try{const {error}=await createClient().auth.updateUser({password});if(error)setError("Password could not be updated. Request a new recovery link if this one has expired.");else setMessage("Password updated. You can now sign in with your new password.")}catch{setError("Could not connect. Please try again.")}finally{setLoading(false)}}
 return <main className="shell account-page"><nav className="nav"><Brand/></nav><div className="card recovery-form"><h1>Choose a new password.</h1>
 {checking?<p className="muted">Checking your recovery link…</p>:!ready?<p className="muted">Open this page from the password-reset email. If the link has expired, request a new one.</p>:<form onSubmit={submit} className="form-stack" aria-busy={loading}><label>New password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{message&&<div role="status" className="status ok">{message}</div>}<button disabled={loading} className="btn primary">{loading?"Updating…":"Update password"}</button></form>}{error&&<div role="alert" className="status warn">{error}</div>}<div className="recovery-return"><Link href="/login">Return to sign in</Link></div><AuthLegalLinks/></div></main>;
}

