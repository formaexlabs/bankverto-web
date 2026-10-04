"use client";
import {Suspense} from "react";import {usePathname} from "next/navigation";
import AppNav from "./AppNav";import Footer from "./Footer";import RouteProgress from "./RouteProgress";import CookieConsent from "./CookieConsent";
import {NavigationContext} from './NavigationContext';
const publicRoutes=new Set(["/","/pricing","/login","/signup","/forgot-password","/reset-password","/privacy","/terms","/cookies"]);const detail=(p:string)=>/^\/statements\/[^/]+$/.test(p);
export default function PersistentShell({children}:{children:React.ReactNode}){const pathname=usePathname();const show=!publicRoutes.has(pathname)&&!detail(pathname)&&pathname!=="/ca/invite/accept";return <div className={`app-root ${show?"has-persistent-nav":""}`}><Suspense fallback={null}><RouteProgress/></Suspense>{show&&<div className="persistent-nav"><AppNav/></div>}<div className="root-content"><NavigationContext.Provider value={show}>{children}</NavigationContext.Provider></div><Footer/><CookieConsent/></div>}
