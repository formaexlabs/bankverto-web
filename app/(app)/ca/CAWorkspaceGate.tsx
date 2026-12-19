'use client';
import {Fragment,useCallback,useEffect,useState} from 'react';
import {workspaceCookieValue} from '@/lib/ca-workspace-request';
import {usePathname,useSearchParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import {caNavigationMembership} from '@/lib/ca-navigation';
import {caPageAccess,isRetiredCaPage} from '@/lib/ca-page-access';
import {useWorkspaceTransition} from '@/app/components/NavigationContext';
import RouteSkeleton from '../../components/RouteSkeleton';

export default function CAWorkspaceGate({children}:{children:React.ReactNode}){
 const path=usePathname(),query=useSearchParams(),router=useRouter();
 const {pendingWorkspaceMode}=useWorkspaceTransition();
 const retired=isRetiredCaPage(path);
 const [items,setItems]=useState<{workspace_id:string;role:string;client_id?:string|null}[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saved,setSaved]=useState('');
 const loadData=useCallback((signal?:AbortSignal)=>{
  // One quiet retry for a transient failure; only the second failure is shown.
  const attempt=(n:number):Promise<void>=>{
   const timeout=AbortSignal.timeout(15000),requestSignal=signal?AbortSignal.any([signal,timeout]):timeout;
   return fetch('/api/ca/workspaces',{cache:'no-store',signal:requestSignal}).then(async r=>{
    const d=await r.json().catch(()=>({}));
    if(!signal?.aborted)setSaved(workspaceCookieValue(document.cookie));
    if(!r.ok||!Array.isArray(d.workspaces))throw Error('Workspace access could not load. Please retry.');
    if(!signal?.aborted){setItems(d.workspaces);setError('');setLoading(false);}
   }).catch(e=>{
    if(signal?.aborted)return;
    if(n===0)return new Promise<void>(resolve=>setTimeout(resolve,250)).then(()=>signal?.aborted?undefined:attempt(1));
    setError(e instanceof Error&&e.name!=='TimeoutError'&&e.name!=='AbortError'?e.message:'Workspace access could not load. Please retry.');
    setLoading(false);
   });
  };
  return attempt(0);
 },[]);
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
 if(pendingWorkspaceMode==='personal')return <RouteSkeleton variant="dashboard"/>;
 if(loading)return <RouteSkeleton variant="ca"/>;
 if(error)return <div className="page ca-page"><section className="card"><h1>Workspace access unavailable</h1><p className="status warn" role="alert">{error}</p><button className="btn" onClick={()=>void load()}>Retry</button><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></section></div>;
 const access=caPageAccess(path,query.get('workspaceId')||saved,items);
 if(access==='missing')return <div className="page ca-page"><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice to add clients and upload their statements.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></section></div>;
 if(access==='selection_required')return <div className="page ca-page"><section className="card"><h1>Choose an available workspace</h1><p className="muted">You no longer have access to this workspace. Choose another practice.</p><Link className="btn primary" href="/workspaces?choose=1">Choose workspace</Link></section></div>;
 if(!query.get('workspaceId'))return <RouteSkeleton variant="ca"/>;
 return <Fragment key={query.get('workspaceId')+':'+(query.get('clientId')||'')}>{children}</Fragment>;
}
