'use client';
import {Fragment,useCallback,useEffect,useState} from 'react';
import {workspaceCookieValue} from '@/lib/ca-workspace-request';
import {usePathname,useSearchParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import {caNavigationMembership} from '@/lib/ca-navigation';
import {caPageAccess,isRetiredCaPage} from '@/lib/ca-page-access';
import RouteSkeleton from '../../components/RouteSkeleton';

export default function CAWorkspaceGate({children}:{children:React.ReactNode}){
 const path=usePathname(),query=useSearchParams(),router=useRouter();
 const retired=isRetiredCaPage(path);
 const [items,setItems]=useState<{workspace_id:string;role:string;client_id?:string|null}[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saved,setSaved]=useState('');
 const loadData=useCallback((signal?:AbortSignal)=>{const timeout=AbortSignal.timeout(15000);
return fetch('/api/ca/workspaces',{cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout}).then(async (r)=>{
const d=await r.json().catch(()=>({}));
   if(!signal?.aborted)setSaved(workspaceCookieValue(document.cookie));
if(!r.ok||!Array.isArray(d.workspaces))throw Error('Workspace access could not load. Please retry.');
if(!signal?.aborted)setItems(d.workspaces);
}).catch(e=>{if(!signal?.aborted)setError(e instanceof Error&&e.name!=='TimeoutError'?e.message:'Workspace access could not load. Please retry.')}).finally(()=>{if(!signal?.aborted)setLoading(false)});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError('');return loadData(...args)};
 useEffect(()=>{if(retired)return;const controller=new AbortController();void loadData(controller.signal);return()=>controller.abort()},[retired,loadData]);
 useEffect(()=>{
  if(retired||loading||error||query.get('workspaceId'))return;
  const selected=caNavigationMembership(items,saved,path==='/ca/portal');
  if(!selected)return;
  const next=new URLSearchParams(query.toString());next.set('workspaceId',selected.workspace_id);
  router.replace(path+'?'+next.toString(),{scroll:false});
 },[retired,loading,error,query,items,saved,path,router]);
 if(retired)return <>{children}</>;
 if(loading)return <RouteSkeleton variant="ca"/>;
 if(error)return <main className="page ca-page"><section className="card"><h1>Workspace access unavailable</h1><p className="status warn" role="alert">{error}</p><button className="btn" onClick={()=>void load()}>Retry</button><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></section></main>;
 const access=caPageAccess(path,query.get('workspaceId')||saved,items);
 if(access==='missing')return <main className="page ca-page"><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice to add clients and upload their statements.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></section></main>;
 if(access==='selection_required')return <main className="page ca-page"><section className="card"><h1>Choose an available workspace</h1><p className="muted">You no longer have access to this workspace. Choose another practice.</p><Link className="btn primary" href="/workspaces?choose=1">Choose workspace</Link></section></main>;
 if(!query.get('workspaceId'))return <RouteSkeleton variant="ca"/>;
 return <Fragment key={query.get('workspaceId')+':'+(query.get('clientId')||'')}>{children}</Fragment>;
}
