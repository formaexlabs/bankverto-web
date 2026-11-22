"use client";
import {Suspense,useEffect} from "react";import {usePathname} from "next/navigation";
import dynamic from "next/dynamic";
import Footer from "./Footer";import RouteProgress from "./RouteProgress";
import {NavigationContext} from './NavigationContext';
import {isProtectedPage} from '@/lib/navigation';
import {createClient} from '@/lib/supabase/browser';
// Authenticated navigation is large (Supabase, workspace menus, commands).
// Don't include those modules in the initial public-marketing JS bundle.
const AppNav=dynamic(()=>import("./AppNav"));
const WorkspaceContextBar=dynamic(()=>import("./WorkspaceContextBar"));
export default function PersistentShell({children}:{children:React.ReactNode}){const pathname=usePathname();const show=isProtectedPage(pathname)&&pathname!=="/ca/invite/accept"&&!pathname.startsWith('/workspaces');useEffect(()=>{createClient()},[]);return <div className={`app-root ${show?"has-persistent-nav":""}`}><a className="skip-link" href="#main-content">Skip to content</a><Suspense fallback={null}><RouteProgress/></Suspense>{show&&<div className="persistent-nav"><AppNav/></div>}<div className="root-content" id="main-content" tabIndex={-1}>{show&&<Suspense fallback={<div className="workspace-context-bar" aria-hidden="true"/>}><WorkspaceContextBar/></Suspense>}<NavigationContext.Provider value={show}>{children}</NavigationContext.Provider></div><Footer/></div>}
