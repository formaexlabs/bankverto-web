import {Suspense} from 'react';
import '@/app/styles/public.css';
import Footer from '@/app/components/Footer';
import RouteProgress from '@/app/components/RouteProgress';

export default function PublicLayout({children}:{children:React.ReactNode}){
 return <div className="app-root public-root">
   <a className="skip-link" href="#main-content">Skip to content</a>
   <Suspense fallback={null}><RouteProgress/></Suspense>
   <div className="root-content" id="main-content" tabIndex={-1}>{children}</div>
   <Footer/>
 </div>;
}
