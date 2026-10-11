"use client";
import {Suspense,useContext,useEffect,useRef,useState} from "react";import Link from "./WorkspaceNavLink";import {usePathname,useSearchParams} from "next/navigation";import {createClient} from "@/lib/supabase/browser";import Brand from "./Brand";
import {settingsHref} from '@/lib/workspace-routes';
import {caNavigationMembership} from "@/lib/ca-navigation";
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {LayoutDashboard,Files,ArrowLeftRight,ChartNoAxesCombined,MessageCircle,WalletCards,CalendarDays,Landmark,FileChartColumn,Tag,Users,ClipboardCheck,SlidersHorizontal,ListChecks,BookOpen,Settings,ArrowUpRight,Repeat2,ShieldCheck,History,Upload,Building2,UserRound} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {NavigationContext} from "./NavigationContext";
import WorkspaceCommand from "./WorkspaceCommand";
const personalPrimary=[["Overview","/dashboard"],["Statements","/statements"],["Transactions","/transactions"],["Analytics","/analytics"],["Money Assistant","/assistant"],["Accounts","/accounts"]];const personalMore=[["Budgets","/budgets"],["Subscriptions","/subscriptions"],["Reports","/reports"],["Merchant memory","/merchant-memory"]];const practicePrimary=[["Overview","/ca"],["Clients","/ca/clients"],["Documents","/ca/documents"],["Review","/ca/review"]];const practiceMore=[["Rules","/ca/rules"],["Reconciliation","/ca/reconciliation"],["Invoices","/ca/invoices"],["Ledger mapping","/ca/ledger"]];
const practiceManage=[["Reports","/ca/reports"],["Audit trail","/ca/audit"]];
const navigationIcons:Record<string,LucideIcon>={"/dashboard":LayoutDashboard,"/statements":Files,"/transactions":ArrowLeftRight,"/analytics":ChartNoAxesCombined,"/assistant":MessageCircle,"/budgets":WalletCards,"/subscriptions":CalendarDays,"/accounts":Landmark,"/reports":FileChartColumn,"/merchant-memory":Tag,"/ca":LayoutDashboard,"/ca/clients":Users,"/ca/documents":Files,"/ca/review":ClipboardCheck,"/ca/rules":SlidersHorizontal,"/ca/reconciliation":ListChecks,"/ca/invoices":Files,"/ca/ledger":BookOpen,"/ca/reports":FileChartColumn,"/ca/audit":History,"/ca/portal":UserRound};
function NavigationContent({admin,caWorkspaceId}:{admin?:boolean;caWorkspaceId?:string}){const pathname=usePathname();const search=useSearchParams().toString();const navRef=useRef<HTMLElement|null>(null);const [caUpload,setCaUpload]=useState(false);const ca=!!caWorkspaceId||pathname.startsWith("/ca")||pathname==="/upload"&&(caUpload||new URLSearchParams(search).get("ca")==="1");const portal=pathname==="/ca/portal";const [open,setOpen]=useState(false);const [workspace,setWorkspace]=useState(caWorkspaceId||new URLSearchParams(search).get("workspaceId")||"");const [workspaceName,setWorkspaceName]=useState("");const [clientAccess,setClientAccess]=useState(false);const [clientId,setClientId]=useState("");const [accessResolved,setAccessResolved]=useState(false);const [adminAccess,setAdminAccess]=useState(!!admin);
useEffect(()=>{if(admin!==undefined){setAdminAccess(admin);return}const s=createClient();let alive=true;s.auth.getUser().then(async({data})=>{if(!data.user||!alive)return;const {data:profile}=await s.from("profiles").select("role").eq("id",data.user.id).maybeSingle();if(alive)setAdminAccess(profile?.role==="admin")}).catch(()=>{});return()=>{alive=false}},[admin]);
useEffect(()=>{setOpen(false);navRef.current?.querySelectorAll('details').forEach(item=>item.open=false);setCaUpload(pathname==="/upload"&&new URLSearchParams(window.location.search).get("ca")==="1");setWorkspace(caWorkspaceId||new URLSearchParams(window.location.search).get("workspaceId")||workspaceCookieValue(document.cookie))},[pathname,caWorkspaceId,search]);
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
},[open]);
useEffect(()=>{setAccessResolved(!ca);setClientAccess(false);setClientId("");if(!ca)return;const controller=new AbortController();fetch("/api/ca/workspaces",{signal:controller.signal,cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw Error();const match=caNavigationMembership<{workspace_id:string;workspace_name:string;role:string;client_id?:string|null}>(d.workspaces||[],workspace,portal);if(!workspace&&match)setWorkspace(match.workspace_id);setWorkspaceName(match?.workspace_name||"CA practice");setClientAccess(!!match&&!["owner","admin"].includes(match.role));setClientId(match?.client_id||"");setAccessResolved(Boolean(match))}).catch(()=>{setWorkspaceName("CA practice");setAccessResolved(false)});return()=>controller.abort()},[ca,workspace,portal]);
const active=(href:string)=>pathname===href||href!=="/ca"&&pathname.startsWith(href+"/");const caHref=(href:string)=>workspace&&href.startsWith("/ca")?`${href}?workspaceId=${encodeURIComponent(workspace)}`:href;
const primary=ca?(!accessResolved?[["Overview","/ca"]]:clientAccess?[["Client portal","/ca/portal"],["Documents","/ca/documents"]]:practicePrimary):personalPrimary;
const navLinks=(items:string[][])=>items.map(([label,href])=>{const Icon=navigationIcons[href]||Files;return <Link key={href} className={active(href)?"active":""} aria-current={active(href)?"page":undefined} href={caHref(href)}><Icon size={18} strokeWidth={1.5} aria-hidden="true"/><span>{label}</span></Link>});
const commandDestinations=[
 ...primary.map(([label,href])=>({label,href:caHref(href)})),
 ...(ca?accessResolved&&!clientAccess?[...practiceMore,...practiceManage].map(([label,href])=>({label,href:caHref(href)})):[]:personalMore.map(([label,href])=>({label,href}))),
 ...(!ca||accessResolved&&(!clientAccess||clientId)?[{label:"Upload statements",href:ca?clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload"):"/upload"}]:[]),
 ...(!ca||accessResolved&&!clientAccess?[{label:"Billing",href:ca?caHref("/ca/billing"):"/billing"}]:[]),
 {label:"Settings",href:settingsHref(ca?"ca":"personal",workspace)},
 {label:"Help & support",href:ca?caHref("/ca/support"):"/support"},
 {label:"Switch workspace",href:"/workspaces"},
];
return <header ref={navRef} className={`app-nav workspace-navigation ${open?"menu-open":""}`}>
 <Brand href={ca?caHref("/ca"):"/dashboard"}/>
 <div className="workspace-identity" title={ca?workspaceName:"Personal finance"}>{ca?<Building2 size={18} aria-hidden="true"/>:<UserRound size={18} aria-hidden="true"/>}<span><small>{ca?"CA workspace":"Your workspace"}</small><strong>{ca?workspaceName||"CA practice":"Personal finance"}</strong></span></div>
 <button className="mobile-menu-button" type="button" aria-expanded={open} aria-controls="app-navigation" aria-label={open?"Close navigation":"Open navigation"} onClick={()=>setOpen(v=>!v)}><span className="menu-lines" aria-hidden="true"><i/><i/></span></button>
 <div id="app-navigation" className="app-nav-panel">
  <WorkspaceCommand key={pathname+search} onOpen={()=>setOpen(false)} destinations={commandDestinations}/>
  <p className="mobile-workspace-name">{ca?workspaceName||"CA practice":"Personal finance"}</p>
  {pathname!=="/dashboard"&&<Link className="btn primary app-upload" href={ca?(clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload")):"/upload"}><Upload size={16} aria-hidden="true"/><span>Upload statement</span></Link>}
  <nav className="app-nav-main" aria-label={ca?"CA workspace":"Personal workspace"}>
   <div className="app-nav-section"><span className="nav-section-label">{ca?"Practice":"Finances"}</span>{navLinks(primary)}</div>
   {ca&&accessResolved&&!clientAccess&&<><details className="app-nav-section nav-fold" key={"accounting-"+pathname} defaultOpen={practiceMore.some(([,href])=>active(href))}><summary>Accounting tools</summary>{navLinks(practiceMore)}</details><details className="app-nav-section nav-fold" key={"management-"+pathname} defaultOpen={practiceManage.some(([,href])=>active(href))}><summary>Management</summary>{navLinks(practiceManage)}</details></>}
   {!ca&&<details className="app-nav-section nav-fold" key={"personal-"+pathname} defaultOpen={personalMore.some(([,href])=>active(href))}><summary>More tools</summary>{navLinks(personalMore)}</details>}
  </nav>
  <div className="app-nav-actions">
   {(!ca||accessResolved&&!clientAccess)&&<Link className={active(ca?"/ca/billing/upgrade":"/billing/upgrade")?"app-nav-link active":"app-nav-link"} href={ca?caHref("/ca/billing/upgrade"):"/billing/upgrade"}><ArrowUpRight size={18} aria-hidden="true"/><span>Upgrade</span></Link>}
   <Link className={active(ca?"/ca/settings":"/settings")?"app-nav-link active":"app-nav-link"} href={settingsHref(ca?"ca":"personal",workspace)}><Settings size={18} aria-hidden="true"/><span>Settings</span></Link>
   {adminAccess&&<Link className="app-nav-link" href="/admin"><ShieldCheck size={18} aria-hidden="true"/><span>Admin</span></Link>}
   <Link className="app-nav-link workspace-change" href="/workspaces"><Repeat2 size={18} aria-hidden="true"/><span>Switch workspace</span></Link>
  </div>
 </div>
</header>}


export default function AppNav(props:{admin?:boolean;caWorkspaceId?:string}){const persistent=useContext(NavigationContext);return persistent?null:<Suspense fallback={null}><NavigationContent {...props}/></Suspense>;}
