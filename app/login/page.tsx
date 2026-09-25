'use client';
import {useState} from 'react';
import {createClient} from '@/lib/supabase/browser';
import Link from 'next/link';
import Brand from '../components/Brand';

export default function Login(){
 const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState(''); const [loading,setLoading]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setLoading(true);setError('');const {error}=await createClient().auth.signInWithPassword({email,password});if(error)setError(error.message);else location.href='/workspaces';setLoading(false);}
 return <main className="auth-shell">
  <section className="auth-aside"><div><Brand className="auth-brand"/><h1>Financial data, without the black box.</h1><p>Convert statements into structured, reviewable transactions while keeping the workflow private and deterministic.</p></div><div className="auth-proof"><div>Private workspace storage</div><div>5 uploads every calendar month</div><div>AI enrichment stays reviewable</div></div></section>
  <section className="auth-form"><div className="auth-card"><div className="eyebrow">Secure workspace</div><h1>Sign in.</h1><p className="muted">Continue to your Bankverto workspace.</p><form onSubmit={submit} className="grid"><label>Email<input required autoComplete="email" type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required autoComplete="current-password" type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><div style={{textAlign:"right",marginTop:-4}}><Link href="/forgot-password">Forgot password?</Link></div>{error&&<div className="status warn">{error}</div>}<button disabled={loading} className="btn primary" type="submit">{loading?"Signing in…":"Sign in ↗"}</button></form><p className="muted" style={{marginTop:24}}>New to Bankverto? <Link href="/signup">Create an account</Link></p></div></section>
 </main>;
}
