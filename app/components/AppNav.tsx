"use client";
import {Suspense,useCallback,useContext,useEffect,useRef,useState,useSyncExternalStore} from "react";import Link from "./WorkspaceNavLink";import {usePathname,useSearchParams,useRouter} from "next/navigation";import {createClient} from "@/lib/supabase/browser";import Brand from "./Brand";
import ActionIcon from './ActionIcon';
import {settingsHref} from '@/lib/workspace-routes';
import {caNavigationMembership} from "@/lib/ca-navigation";
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {iconForRoute,productIcons} from './icons/iconRegistry';
const {upload:UploadGlyph,settings:SettingsGlyph,admin:AdminGlyph,switchWorkspace:SwitchGlyph}=productIcons;
import {NavigationContext} from "./NavigationContext";
import WorkspaceCommand from "./WorkspaceCommand";
import dynamic from "next/dynamic";
const CreatePracticeDialog=dynamic(()=>import("./CreatePracticeDialog"));
const UploadDrawer=dynamic(()=>import("./UploadDrawer"));
const personalPrimary=[["Overview","/dashboard"],["Transactions","/transactions"],["Accounts","/accounts"],["Analytics","/analytics"],["Planning","/plan"],["Money Assistant","/assistant"]];
const personalMore=[["Statements","/transactions?tab=statements"],["Merchant rules","/transactions?tab=merchants"],["Budgets","/plan?tab=budgets"],["Subscriptions","/plan?tab=subscriptions"],["Financial reports","/analytics?tab=reports"]];
const practicePrimary=[["Overview","/ca"],["Clients","/ca/clients"],["Statements","/ca/documents"],["Books & matching","/ca/books"],["Tally & rules","/ca/tally"],["Reports","/ca/reports"]];
const practiceMore=[["Review","/ca/books?tab=review"],["Reconciliation","/ca/books?tab=reconciliation"],["Invoice matching","/ca/books?tab=invoices"],["Account mapping","/ca/tally?tab=mapping"],["Saved rules","/ca/tally?tab=rules"],["Activity history","/ca/reports?tab=activity"]];
const subscribeWorkspace=(notify:()=>void)=>{window.addEventListener('popstate',notify);window.addEventListener('focus',notify);return()=>{window.removeEventListener('popstate',notify);window.removeEventListener('focus',notify)}};
const workspaceSnapshot=()=>workspaceCookieValue(document.cookie);
const emptyWorkspace=()=>'';
function NavigationContent({caWorkspaceId}:{caWorkspaceId?:string}){const router=useRouter();const pathname=usePathname();const search=useSearchParams().toString();const navRef=useRef<HTMLElement|null>(null);const ca=!!caWorkspaceId||pathname.startsWith("/ca")||pathname==="/upload"&&new URLSearchParams(search).get("ca")==="1";const portal=pathname==="/ca/portal";const routeKey=pathname+'?'+search;const accountScope=!ca?(pathname.match(/^\/accounts\/([0-9a-f-]{36})$/i)?.[1]||new URLSearchParams(search).get('accountId')||''):'';const personalUploadHref='/upload'+(accountScope&&/^[0-9a-f-]{36}$/i.test(accountScope)?'?'+new URLSearchParams({accountId:accountScope}):'');
const [drawerRoute,setDrawerRoute]=useState('');const drawerOpen=drawerRoute===routeKey;
const [switchItems,setSwitchItems]=useState<{workspace_id:string;workspace_name:string;role:string}[]>([]);
const [switchOpen,setSwitchOpen]=useState(false);
const [switchStatus,setSwitchStatus]=useState<"loading"|"ready"|"error">("loading");
const [openRoute,setOpenRoute]=useState('');const open=openRoute===routeKey;
useEffect(()=>{if(!switchOpen)return;const c=new AbortController();fetch('/api/ca/workspaces',{cache:'no-store',signal:c.signal}).then(r=>r.ok?r.json():null).then(d=>{if(c.signal.aborted)return;if(Array.isArray(d?.workspaces)){setSwitchItems(d.workspaces);setSwitchStatus('ready')}else setSwitchStatus('error')}).catch(()=>{if(!c.signal.aborted)setSwitchStatus('error')});return()=>c.abort()},[switchOpen]);
const setOpen=useCallback((value:boolean|((previous:boolean)=>boolean))=>setOpenRoute((typeof value==='function'?value(open):value)?routeKey:''),[open,routeKey]);
const savedWorkspace=useSyncExternalStore(subscribeWorkspace,workspaceSnapshot,emptyWorkspace);
const [fallbackWorkspace,setWorkspace]=useState('');
const workspace=caWorkspaceId||new URLSearchParams(search).get('workspaceId')||savedWorkspace||fallbackWorkspace;
const accessKey=JSON.stringify([ca,workspace,portal]);
const [access,setAccess]=useState<{key:string;name:string;client:boolean;clientId:string;resolved:boolean}|null>(null);
const currentAccess=access?.key===accessKey?access:null;
const workspaceName=currentAccess?.name||'';const clientAccess=currentAccess?.client||false;const clientId=currentAccess?.clientId||'';const accessResolved=!ca||currentAccess?.resolved===true;
const [adminAccess,setAdminAccess]=useState(false);
useEffect(()=>{const s=createClient();let alive=true;Promise.resolve(s.rpc("is_admin")).then(({data:isOwner,error})=>{if(alive)setAdminAccess(!error&&isOwner===true)}).catch(()=>{if(alive)setAdminAccess(false)});return()=>{alive=false}},[]);
useEffect(()=>{
 if(!open)return;
 const media=window.matchMedia("(max-width:1023px)");
 if(!media.matches)return;
 const previous=document.body.style.overflow;
 const mobileTrigger=navRef.current?.querySelector<HTMLButtonElement>(".mobile-menu-button");
 document.body.style.overflow="hidden";
 mobileTrigger?.focus({preventScroll:true});
 const close=()=>{setOpen(false);navRef.current?.querySelector<HTMLButtonElement>(".mobile-menu-button")?.focus()};
 const onKey=(event:KeyboardEvent)=>{
  if(event.key==="Escape"){event.preventDefault();close();return}
  if(event.key!=="Tab"||!navRef.current)return;
  const items=[...navRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),select:not([disabled]),summary')].filter(item=>item.getClientRects().length>0);
  const first=items[0],last=items[items.length-1];
  if(!first||!last)return;
  if(!items.includes(document.activeElement as HTMLElement)){event.preventDefault();(event.shiftKey?last:first).focus();return}
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
 };
 const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!navRef.current?.contains(event.target))setOpen(false)};
 const resize=()=>{if(!media.matches)setOpen(false)};
 window.addEventListener("keydown",onKey);document.addEventListener("pointerdown",outside);media.addEventListener("change",resize);
 return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",onKey);document.removeEventListener("pointerdown",outside);media.removeEventListener("change",resize)};
},[open,setOpen]);
useEffect(()=>{if(!ca)return;const controller=new AbortController();fetch("/api/ca/workspaces",{signal:controller.signal,cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({}));if(controller.signal.aborted)return;if(!r.ok)throw Error();const match=caNavigationMembership<{workspace_id:string;workspace_name:string;role:string;client_id?:string|null}>(d.workspaces||[],workspace,portal);if(!workspace&&match)setWorkspace(match.workspace_id);setAccess({key:accessKey,name:match?.workspace_name||"CA practice",client:!!match&&!["owner","admin"].includes(match.role),clientId:match?.client_id||'',resolved:Boolean(match)})}).catch(()=>{if(!controller.signal.aborted)setAccess({key:accessKey,name:'CA practice',client:false,clientId:'',resolved:false})});return()=>controller.abort()},[ca,workspace,portal,accessKey]);
const [directory,setDirectory]=useState<{workspace:string;clients:{id:string;name:string;status:string}[]}>({workspace:'',clients:[]});
useEffect(()=>{
 if(!ca||!workspace||!accessResolved||clientAccess)return;
 const controller=new AbortController();
 fetch('/api/ca/clients?workspaceId='+encodeURIComponent(workspace),{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(d=>{if(!controller.signal.aborted&&d?.workspaceId===workspace&&Array.isArray(d.clients))setDirectory({workspace,clients:d.clients.filter((c:{status:string})=>c.status==='active')})}).catch(()=>{});
 return()=>controller.abort();
},[ca,workspace,accessResolved,clientAccess]);
const [createRoute,setCreateRoute]=useState('');
useEffect(()=>{
 if(ca&&(!accessResolved||!workspace))return;
 // Store only mode and the already authorized CA selection, never account/client data.
 document.cookie='bankverto_last_workspace='+(ca?'ca':'personal')+'; Path=/; SameSite=Lax; Secure';
 if(ca)document.cookie='bankverto_ca_workspace='+encodeURIComponent(workspace)+'; Path=/; SameSite=Lax; Secure';
},[ca,workspace,accessResolved]);
const activeClient=new URLSearchParams(search).get('clientId')||'';
const currentClients=directory.workspace===workspace?directory.clients:[];
const changeClient=(id:string)=>{const q=new URLSearchParams(search);q.set('workspaceId',workspace);if(id)q.set('clientId',id);else q.delete('clientId');try{sessionStorage.setItem('bankverto-client:'+workspace,id)}catch{}router.replace(pathname+'?'+q.toString(),{scroll:false});};
useEffect(()=>{
 if(!ca||!workspace||!accessResolved||clientAccess||directory.workspace!==workspace)return;
 // Only active, currently authorized clients may be restored from this tab's selection.
 const q=new URLSearchParams(search),explicit=q.get('clientId');
 try{
  if(explicit&&directory.clients.some(c=>c.id===explicit)){sessionStorage.setItem('bankverto-client:'+workspace,explicit);return;}
  if(explicit)return;
  const saved=sessionStorage.getItem('bankverto-client:'+workspace);
  if(saved&&directory.clients.some(c=>c.id===saved)){q.set('workspaceId',workspace);q.set('clientId',saved);router.replace(pathname+'?'+q.toString(),{scroll:false})}
 }catch{}
},[ca,workspace,accessResolved,clientAccess,directory,search,router,pathname]);
const active=(href:string)=>pathname===href||href!=="/ca"&&pathname.startsWith(href+"/")
  ||href==="/transactions"&&(!ca&&["/statements","/merchant-memory","/upload"].some(p=>pathname===p||pathname.startsWith(p+"/")))
  ||href==="/analytics"&&pathname==="/reports"
  ||href==="/plan"&&["/budgets","/subscriptions"].includes(pathname)
  ||href==="/ca/books"&&["/ca/review","/ca/reconciliation","/ca/invoices"].includes(pathname)
  ||href==="/ca/tally"&&["/ca/ledger","/ca/rules"].includes(pathname)
  ||href==="/ca/reports"&&pathname==="/ca/audit"
  ||href==="/ca/documents"&&pathname==="/ca/upload"
  ;const caHref=(href:string)=>{if(!workspace||!href.startsWith('/ca'))return href;const url=new URL(href,'https://bankverto.invalid');url.searchParams.set('workspaceId',workspace);if(activeClient)url.searchParams.set('clientId',activeClient);return url.pathname+'?'+url.searchParams.toString();};
const primary=ca?(!accessResolved?[["Overview","/ca"]]:clientAccess?[["Client portal","/ca/portal"],["Documents","/ca/documents"]]:practicePrimary):personalPrimary;
const navLinks=(items:string[][])=>items.map(([label,href])=>{const Icon=iconForRoute(href);return <Link key={href} className={active(href)?"active":""} aria-current={pathname===href?"page":active(href)?"location":undefined} href={caHref(href)}><Icon size={18} strokeWidth={1.5} aria-hidden="true"/><span>{label}</span></Link>});
const commandDestinations=[
 ...primary.map(([label,href])=>({label,href:caHref(href)})),
 ...(ca?accessResolved&&!clientAccess?practiceMore.map(([label,href])=>({label,href:caHref(href)})):[]:personalMore.map(([label,href])=>({label,href}))),
 ...(!ca||accessResolved&&(!clientAccess||clientId)?[{label:"Upload statements",href:ca?clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload"):personalUploadHref}]:[]),
 ...(!ca||accessResolved&&!clientAccess?[{label:"Billing & usage",href:ca?caHref("/ca/settings?tab=billing"):"/settings?tab=billing"}]:[]),
 ...(!ca||accessResolved&&!clientAccess?[{label:"Compare plans",href:ca?caHref("/ca/settings?tab=billing&billingView=plans"):"/settings?tab=billing&billingView=plans"}]:[]),
 {label:"Settings",href:settingsHref(ca?"ca":"personal",workspace)},
	 {label:"Help & support",href:ca?caHref("/ca/settings?tab=support"):"/settings?tab=support"},
	 {label:"Switch workspace",href:"/workspaces?choose=1"},
	];
	return <header ref={navRef} className={`app-nav workspace-navigation workbench-navigation ${ca?"ca-navigation":""} ${open?"menu-open":""}`}>
	 <Brand href={ca?caHref("/ca"):"/dashboard"}/>
	 <div className="workspace-identity" title={ca?workspaceName:"Personal finance"}>{ca?<productIcons.workspace size={18} aria-hidden="true"/>:<productIcons.personal size={18} aria-hidden="true"/>}<span><small>{ca?"CA workspace":"Your workspace"}</small><strong>{ca?workspaceName||"CA practice":"Personal finance"}</strong></span></div>
	 <button className="mobile-menu-button" type="button" aria-expanded={open} aria-controls="app-navigation" aria-label={open?"Close navigation":"Open navigation"} onClick={()=>setOpen(v=>!v)}><span className="menu-lines" aria-hidden="true"><i/><i/></span></button>
	 <div id="app-navigation" className="app-nav-panel">
	  {ca&&<p className="mobile-workspace-name"><small>CA workspace</small><strong>{workspaceName||"CA practice"}</strong></p>}
	  <WorkspaceCommand key={pathname+search} onOpen={()=>setOpen(false)} destinations={commandDestinations}/>
	  {!ca&&<p className="mobile-workspace-name">Personal finance</p>}
	  <div className={ca?"ca-nav-task-actions":"personal-nav-task-actions"} style={ca?undefined:{display:"contents"}}>
	   <details className="workspace-switch-details" open={switchOpen} onToggle={e=>{const next=e.currentTarget.open;if(next)setSwitchStatus("loading");setSwitchOpen(next)}}><summary className="app-nav-link workspace-change"><SwitchGlyph size={18} strokeWidth={1.5} aria-hidden="true"/><span>Switch workspace</span></summary><div><Link href="/dashboard" aria-current={!ca?"page":undefined} onClick={()=>setSwitchOpen(false)}>Personal finance</Link>{switchStatus==="loading"?<small role="status">Loading CA practices…</small>:switchStatus==="error"?<small role="status">Could not load practices. Close and reopen to retry.</small>:switchItems.length===0?<small>No CA practices yet.</small>:null}{switchStatus==="ready"&&switchItems.map(w=><Link key={w.workspace_id} aria-current={ca&&workspace===w.workspace_id?"page":undefined} href={(w.role==='owner'||w.role==='admin'?'/ca':'/ca/portal')+'?'+new URLSearchParams({workspaceId:w.workspace_id})} onClick={()=>{document.cookie='bankverto_ca_workspace='+encodeURIComponent(w.workspace_id)+'; Path=/; SameSite=Lax; Secure';setSwitchOpen(false)}}>{w.workspace_name}</Link>)}<button type="button" className="btn" aria-haspopup="dialog" onClick={()=>{setOpen(false);setCreateRoute(routeKey)}}>New CA practice</button><Link href="/workspaces?choose=1" onClick={()=>setSwitchOpen(false)}>Manage workspaces</Link></div></details>
	   {(ca?accessResolved&&(!clientAccess||!!clientId):pathname!=="/upload"&&pathname!=="/ca/upload")&&<Link className="btn primary app-upload" aria-haspopup="dialog" onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){e.preventDefault();setOpen(false);setDrawerRoute(routeKey)}}} href={ca?(clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload")):personalUploadHref}><UploadGlyph size={16} aria-hidden="true"/><span>Upload statement</span></Link>}
	   {ca&&accessResolved&&!clientAccess&&<label className="active-client-picker">Active client<select aria-label="Active client" value={activeClient} onChange={e=>changeClient(e.target.value)}><option value="">All clients</option>{currentClients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
	  </div>
  <nav className="app-nav-main" aria-label={ca?"CA workspace":"Personal workspace"}>
   <div className="app-nav-section"><span className="nav-section-label">{ca?"Practice":"Finances"}</span>{navLinks(primary)}</div>

  </nav>
  <div className="app-nav-actions">
   <Link className={active(ca?"/ca/settings":"/settings")||active(ca?"/ca/billing":"/billing")||active(ca?"/ca/support":"/support")?"app-nav-link active":"app-nav-link"} aria-current={active(ca?"/ca/settings":"/settings")?"page":undefined} href={settingsHref(ca?"ca":"personal",workspace)}><SettingsGlyph size={18} strokeWidth={1.5} aria-hidden="true"/><span>Settings</span></Link>
   {adminAccess&&<Link className={active("/admin")?"app-nav-link active":"app-nav-link"} aria-current={active("/admin")?"page":undefined} href="/admin"><AdminGlyph size={18} strokeWidth={1.5} aria-hidden="true"/><span>Admin</span></Link>}
  </div>
 </div>
 {createRoute===routeKey&&<CreatePracticeDialog onClose={()=>setCreateRoute('')}/>}
 {drawerOpen&&<UploadDrawer ca={ca} workspace={workspace} selectedClient={clientAccess?clientId:activeClient} selectedAccount={accountScope||undefined} clients={clientAccess?[]:currentClients} onClose={()=>setDrawerRoute('')}/>}
 <nav className="mobile-dock" aria-label="Quick navigation">{navLinks(primary.slice(0,3))}<button type="button" aria-expanded={open} aria-controls="app-navigation" onClick={()=>setOpen(value=>!value)}><ActionIcon name={open?'close':'menu'} size={20}/><span>{open?'Close':'Menu'}</span></button></nav>
</header>}


export default function AppNav(props:{caWorkspaceId?:string}){const persistent=useContext(NavigationContext);return persistent?null:<Suspense fallback={null}><NavigationContent {...props}/></Suspense>;}
