import '@/app/styles/public.css';
// No shared public footer or soft-navigation links on the challenge page.
// The verification POST redirects to a new document with a different CSP.
export default function TrialLayout({children}:{children:React.ReactNode}){
 return <div className="app-root public-root"><a className="skip-link" href="#main-content">Skip to content</a><div className="root-content" id="main-content" tabIndex={-1}>{children}</div></div>;
}
