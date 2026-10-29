"use client";
import {Suspense,useCallback,useContext,useEffect,useRef,useState,useSyncExternalStore} from "react";import Link from "./WorkspaceNavLink";import {usePathname,useSearchParams} from "next/navigation";import {createClient} from "@/lib/supabase/browser";import Brand from "./Brand";
import ActionIcon from './ActionIcon';
import {settingsHref} from '@/lib/workspace-routes';
import {caNavigationMembership} from "@/lib/ca-navigation";
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {LayoutDashboard,Files,ArrowLeftRight,ChartNoAxesCombined,MessageCircle,WalletCards,CalendarDays,Landmark,FileChartColumn,Tag,Users,ClipboardCheck,SlidersHorizontal,ListChecks,BookOpen,Settings,Repeat2,ShieldCheck,History,Upload,Building2,UserRound} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {NavigationContext} from "./NavigationContext";
import WorkspaceCommand from "./WorkspaceCommand";
const personalPrimary=[["Overview","/dashboard"],["Statements","/statements"],["Transactions","/transactions"],["Analytics","/analytics"],["Accounts","/accounts"]];const personalMore=[["Money Assistant","/assistant"],["Budgets","/budgets"],["Subscriptions","/subscriptions"],["Merchant memory","/merchant-memory"]];const practicePrimary=[["Overview","/ca"],["Clients","/ca/clients"],["Statements","/ca/documents"],["Review","/ca/review"]];
const practiceToolGroups=[
 {title:"More tools",items:[["Statement checks","/ca/reconciliation"],["Match invoices","/ca/invoices"],["Saved rules","/ca/rules"],["Account mapping","/ca/ledger"],["Reports","/ca/reports"],["Activity history","/ca/audit"]]},
];
const practiceMore=practiceToolGroups.flatMap(group=>group.items);
const navigationIcons:Record<string,LucideIcon>={"/dashboard":LayoutDashboard,"/statements":Files,"/transactions":ArrowLeftRight,"/analytics":ChartNoAxesCombined,"/assistant":MessageCircle,"/budgets":WalletCards,"/subscriptions":CalendarDays,"/accounts":Landmark,"/reports":FileChartColumn,"/merchant-memory":Tag,"/ca":LayoutDashboard,"/ca/clients":Users,"/ca/documents":Files,"/ca/review":ClipboardCheck,"/ca/rules":SlidersHorizontal,"/ca/reconciliation":ListChecks,"/ca/invoices":Files,"/ca/ledger":BookOpen,"/ca/reports":FileChartColumn,"/ca/audit":History,"/ca/portal":UserRound};
const subscribeWorkspace=(notify:()=>void)=>{window.addEventListener('popstate',notify);window.addEventListener('focus',notify);return()=>{window.removeEventListener('popstate',notify);window.removeEventListener('focus',notify)}};
const workspaceSnapshot=()=>workspaceCookieValue(document.cookie);
const emptyWorkspace=()=>'';
function NavigationContent({admin,caWorkspaceId}:{admin?:boolean;caWorkspaceId?:string}){const pathname=usePathname();const search=useSearchParams().toString();const navRef=useRef<HTMLElement|null>(null);const ca=!!caWorkspaceId||pathname.startsWith("/ca")||pathname==="/upload"&&new URLSearchParams(search).get("ca")==="1";const portal=pathname==="/ca/portal";const routeKey=pathname+'?'+search;
const [openRoute,setOpenRoute]=useState('');const open=openRoute===routeKey;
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
 document.body.style.overflow="hidden";
 const close=()=>{setOpen(false);navRef.current?.querySelector<HTMLButtonElement>(".mobile-menu-button")?.focus()};
 const onKey=(event:KeyboardEvent)=>{
  if(event.key==="Escape"){event.preventDefault();close();return}
  if(event.key!=="Tab"||!navRef.current)return;
  const items=[...navRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),summary')].filter(item=>item.getClientRects().length>0);
  const first=items[0],last=items[items.length-1];
  if(!first||!last)return;
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
 };
 const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!navRef.current?.contains(event.target))setOpen(false)};
 const resize=()=>{if(!media.matches)setOpen(false)};
 window.addEventListener("keydown",onKey);document.addEventListener("pointerdown",outside);media.addEventListener("change",resize);
 return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",onKey);document.removeEventListener("pointerdown",outside);media.removeEventListener("change",resize)};
},[open,setOpen]);
useEffect(()=>{if(!ca)return;const controller=new AbortController();fetch("/api/ca/workspaces",{signal:controller.signal,cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({}));if(controller.signal.aborted)return;if(!r.ok)throw Error();const match=caNavigationMembership<{workspace_id:string;workspace_name:string;role:string;client_id?:string|null}>(d.workspaces||[],workspace,portal);if(!workspace&&match)setWorkspace(match.workspace_id);setAccess({key:accessKey,name:match?.workspace_name||"CA practice",client:!!match&&!["owner","admin"].includes(match.role),clientId:match?.client_id||'',resolved:Boolean(match)})}).catch(()=>{if(!controller.signal.aborted)setAccess({key:accessKey,name:'CA practice',client:false,clientId:'',resolved:false})});return()=>controller.abort()},[ca,workspace,portal,accessKey]);
const active=(href:string)=>pathname===href||href!=="/ca"&&pathname.startsWith(href+"/")
  ||href==="/statements"&&pathname==="/upload"&&!ca
  ||href==="/ca/documents"&&pathname==="/ca/upload"
  ||href==="/analytics"&&pathname==="/reports"
  ||href==="/settings"&&pathname.startsWith("/billing")
  ||href==="/ca/settings"&&pathname.startsWith("/ca/billing");const caHref=(href:string)=>workspace&&href.startsWith("/ca")?`${href}?workspaceId=${encodeURIComponent(workspace)}`:href;
const primary=ca?(!accessResolved?[["Overview","/ca"]]:clientAccess?[["Client portal","/ca/portal"],["Documents","/ca/documents"]]:practicePrimary):personalPrimary;
const navLinks=(items:string[][])=>items.map(([label,href])=>{const Icon=navigationIcons[href]||Files;return <Link key={href} className={active(href)?"active":""} aria-current={active(href)?"page":undefined} href={caHref(href)}><Icon size={18} strokeWidth={1.5} aria-hidden="true"/><span>{label}</span></Link>});
const commandDestinations=[
 ...primary.map(([label,href])=>({label,href:caHref(href)})),
 ...(ca?accessResolved&&!clientAccess?practiceMore.map(([label,href])=>({label,href:caHref(href)})):[]:personalMore.map(([label,href])=>({label,href}))),
 ...(!ca?[{label:"Financial reports",href:"/reports"}]:[]),
 ...(!ca||accessResolved&&(!clientAccess||clientId)?[{label:"Upload statements",href:ca?clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload"):"/upload"}]:[]),
 ...(!ca||accessResolved&&!clientAccess?[{label:"Billing & usage",href:ca?caHref("/ca/billing"):"/billing"}]:[]),
 {label:"Settings",href:settingsHref(ca?"ca":"personal",workspace)},
 {label:"Help & support",href:ca?caHref("/ca/support"):"/support"},
 {label:"Switch workspace",href:"/workspaces"},
];
return <header ref={navRef} className={`app-nav workspace-navigation ${open?"menu-open":""}`}>
 <Brand href={ca?caHref("/ca"):"/dashboard"}/>
 <div className="workspace-identity" title={ca?workspaceName:"Personal finance"}>{ca?<Building2 size={18} strokeWidth={1.5} aria-hidden="true"/>:<UserRound size={18} strokeWidth={1.5} aria-hidden="true"/>}<span><small>{ca?"CA workspace":"Your workspace"}</small><strong>{ca?workspaceName||"CA practice":"Personal finance"}</strong></span></div>
 <button className="mobile-menu-button" type="button" aria-expanded={open} aria-controls="app-navigation" aria-label={open?"Close navigation":"Open navigation"} onClick={()=>setOpen(v=>!v)}><span className="menu-lines" aria-hidden="true"><i/><i/></span></button>
 <div id="app-navigation" className="app-nav-panel">
  <WorkspaceCommand key={pathname+search} onOpen={()=>setOpen(false)} destinations={commandDestinations}/>
  <p className="mobile-workspace-name">{ca?workspaceName||"CA practice":"Personal finance"}</p>
  {(ca?accessResolved&&(!clientAccess||!!clientId):pathname!=="/dashboard"&&pathname!=="/upload"&&pathname!=="/ca/upload")&&<Link className="btn primary app-upload" href={ca?(clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload")):"/upload"}><Upload size={16} aria-hidden="true"/><span>Upload statement</span></Link>}
  <nav className="app-nav-main" aria-label={ca?"CA workspace":"Personal workspace"}>
   <div className="app-nav-section"><span className="nav-section-label">{ca?"Practice":"Finances"}</span>{navLinks(primary)}</div>
   {ca&&accessResolved&&!clientAccess&&practiceToolGroups.map(group=>{
    const groupActive=group.items.some(([,href])=>active(href));
    return <details className={"app-nav-section nav-fold practice-tool-fold"+(groupActive?" nav-fold-current":"")} key={group.title+"-"+pathname} open={groupActive}><summary>{group.title}<ActionIcon name="disclosure"/></summary>{navLinks(group.items)}</details>;
   })}
   {!ca&&<details className="app-nav-section nav-fold" key={"personal-"+pathname} open={personalMore.some(([,href])=>active(href))}><summary>More tools<ActionIcon name="disclosure"/></summary>{navLinks(personalMore)}</details>}
  </nav>
  <div className="app-nav-actions">
   <Link className={active(ca?"/ca/settings":"/settings")?"app-nav-link active":"app-nav-link"} aria-current={active(ca?"/ca/settings":"/settings")?"page":undefined} href={settingsHref(ca?"ca":"personal",workspace)}><Settings size={18} strokeWidth={1.5} aria-hidden="true"/><span>Settings</span></Link>
   <Link className={active(ca?"/ca/support":"/support")?"app-nav-link active":"app-nav-link"} aria-current={active(ca?"/ca/support":"/support")?"page":undefined} href={ca?caHref("/ca/support"):"/support"}><MessageCircle size={18} strokeWidth={1.5} aria-hidden="true"/><span>Help</span></Link>
   {adminAccess&&<Link className={active("/admin")?"app-nav-link active":"app-nav-link"} aria-current={active("/admin")?"page":undefined} href="/admin"><ShieldCheck size={18} strokeWidth={1.5} aria-hidden="true"/><span>Admin</span></Link>}
   <Link className="app-nav-link workspace-change" href="/workspaces"><Repeat2 size={18} strokeWidth={1.5} aria-hidden="true"/><span>Switch workspace</span></Link>
  </div>
 </div>
 <nav className="mobile-dock" aria-label="Quick navigation">{navLinks(primary.slice(0,3))}<button type="button" aria-expanded={open} aria-controls="app-navigation" onClick={()=>setOpen(value=>!value)}><ActionIcon name={open?'close':'menu'} size={20}/><span>{open?'Close':'Menu'}</span></button></nav>
</header>}


export default function AppNav(props:{admin?:boolean;caWorkspaceId?:string}){const persistent=useContext(NavigationContext);return persistent?null:<Suspense fallback={null}><NavigationContent {...props}/></Suspense>;}
