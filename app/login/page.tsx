'use client';
import {useState} from 'react';
import {createClient} from '@/lib/supabase/browser';
import Link from 'next/link';

export default function Login(){
 const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState(''); const [loading,setLoading]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setLoading(true);setError('');const {error}=await createClient().auth.signInWithPassword({email,password});if(error)setError(error.message);else location.href='/dashboard';setLoading(false);}
 return <main className='shell' style={{maxWidth:620}}><nav className='nav'><Link className='brand' href='/'>Bank<span>verto</span></Link><Link href='/signup'>Create account</Link></nav><div className='card' style={{marginTop:70}}><div className='eyebrow'>Secure workspace</div><h1 style={{fontSize:52,letterSpacing:'-.06em'}}>Sign in.</h1><form onSubmit={submit} className='grid'><label>Email<input required autoComplete='email' type='email' value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required autoComplete='current-password' type='password' value={password} onChange={e=>setPassword(e.target.value)}/></label><div style={{textAlign:'right',marginTop:-8}}><Link href='/forgot-password'>Forgot password?</Link></div>{error&&<div className='status warn'>{error}</div>}<button disabled={loading} className='btn primary' type='submit'>{loading?'Signing in…':'Sign in'}</button></form></div></main>
}