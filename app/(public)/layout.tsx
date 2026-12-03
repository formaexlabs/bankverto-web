import {Suspense} from 'react';
import '@/app/styles/public.css';
import '@/app/styles/public-v2.css';
import PublicShell from '@/components/public/PublicShell';
import PublicHeader from '@/components/public/PublicHeader';
import PublicFooter from '@/components/public/PublicFooter';
import RouteProgress from '@/app/components/RouteProgress';

export default function PublicLayout({children}:{children:React.ReactNode}){
 return <div className="app-root public-root bv2">
   <PublicShell>
     <a className="skip-link" href="#main-content">Skip to content</a>
     <Suspense fallback={null}><RouteProgress/></Suspense>
     <PublicHeader/>
     <div className="root-content" id="main-content" tabIndex={-1}>{children}</div>
     <PublicFooter/>
   </PublicShell>
 </div>;
}
