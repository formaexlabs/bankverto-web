"use client";
import {Suspense} from "react";import {usePathname} from "next/navigation";
import AppNav from "./AppNav";import Footer from "./Footer";import RouteProgress from "./RouteProgress";import CookieConsent from "./CookieConsent";
import {NavigationContext} from './NavigationContext';
import {isProtectedPage} from '@/lib/navigation';
const detail=(p:string)=>/^\/(?:statements|ca\/documents)\/[^/]+$/.test(p);
export default function PersistentShell({children}:{children:React.ReactNode}){const pathname=usePathname();const show=isProtectedPage(pathname)&&!detail(pathname)&&pathname!=="/ca/invite/accept"&&!pathname.startsWith('/workspaces');return <div className={`app-root ${show?"has-persistent-nav":""}`}><a className="skip-link" href="#main-content">Skip to content</a><Suspense fallback={null}><RouteProgress/></Suspense>{show&&<div className="persistent-nav"><AppNav/></div>}<div className="root-content" id="main-content" tabIndex={-1}><NavigationContext.Provider value={show}>{children}</NavigationContext.Provider></div><Footer/><CookieConsent/></div>}
