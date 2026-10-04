import type {Metadata} from 'next';
import {Suspense} from 'react';
import CAWorkspaceGate from './CAWorkspaceGate';
export const metadata:Metadata={title:'CA practice | Bankverto'};
export default function Layout({children}:{children:React.ReactNode}){return <Suspense fallback={<main className="page"><p role="status">Opening CA workspace…</p></main>}><CAWorkspaceGate>{children}</CAWorkspaceGate></Suspense>}
