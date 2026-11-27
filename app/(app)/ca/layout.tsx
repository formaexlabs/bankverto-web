import type {Metadata} from 'next';
import {Suspense} from 'react';
import CAWorkspaceGate from './CAWorkspaceGate';
import RouteSkeleton from '../../components/RouteSkeleton';
export const metadata:Metadata={title:'CA practice | Bankverto'};
export default function Layout({children}:{children:React.ReactNode}){return <Suspense fallback={<RouteSkeleton variant="ca"/>}><CAWorkspaceGate>{children}</CAWorkspaceGate></Suspense>}
