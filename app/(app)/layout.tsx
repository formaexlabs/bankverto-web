import '@/app/styles/app-shell.css';
import PersistentShell from '@/app/components/PersistentShell';

export const dynamic="force-dynamic";
export default function AppLayout({children}:{children:React.ReactNode}){
 return <PersistentShell>{children}</PersistentShell>;
}
