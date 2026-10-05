'use client';
import {useCallback,useEffect,useState} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {caPageAccess} from '@/lib/ca-page-access';
import RouteSkeleton from '../components/RouteSkeleton';

export default function CAWorkspaceGate({children}:{children:React.ReactNode}){
 const path=usePathname(),query=useSearchParams();
 const invitation=path==='/ca/invite/accept';
 const [items,setItems]=useState<{workspace_id:string}[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saved,setSaved]=useState('');
 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);setError('');
  try{
   try{setSaved(decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||''))}catch{setSaved('')}
   const timeout=AbortSignal.timeout(15000);
   const r=await fetch('/api/ca/workspaces',{cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout});
   const d=await r.json().catch(()=>({}));
   if(!r.ok||!Array.isArray(d.workspaces))throw Error('Workspace access could not load. Please retry.');
   if(!signal?.aborted)setItems(d.workspaces);
  }catch(e){if(!signal?.aborted)setError(e instanceof Error&&e.name!=='TimeoutError'?e.message:'Workspace access could not load. Please retry.')}
  finally{if(!signal?.aborted)setLoading(false)}
 },[]);
 useEffect(()=>{if(invitation)return;const controller=new AbortController();void load(controller.signal);return()=>controller.abort()},[invitation,load]);
 if(invitation)return <>{children}</>;
 if(loading)return <RouteSkeleton variant="ca"/>;
 if(error)return <main className="page"><section className="card"><h1>Workspace access unavailable</h1><p className="status warn" role="alert">{error}</p><button className="btn" onClick={()=>void load()}>Retry</button><Link className="btn" href="/workspaces">All workspaces</Link></section></main>;
 const access=caPageAccess(path,query.get('workspaceId')||saved,items);
 if(access==='missing')return <main className="page"><section className="card"><div className="eyebrow">CA practice</div><h1>No CA workspace yet</h1><p className="muted">Create a practice workspace before adding clients, uploading documents or using accounting tools.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link><Link className="btn" href="/workspaces">All workspaces</Link></section></main>;
 if(access==='selection_required')return <main className="page"><section className="card"><h1>Choose an available workspace</h1><p className="muted">This workspace was removed or is no longer available to your account. Choose a practice you can access.</p><Link className="btn primary" href="/workspaces">Choose workspace</Link></section></main>;
 return <>{children}</>;
}
