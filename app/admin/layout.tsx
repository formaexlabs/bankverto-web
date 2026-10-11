import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export const metadata:Metadata={title:'Administration | Bankverto',robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)notFound();
 const {data:allowed,error}=await s.rpc('is_admin');
 if(error||allowed!==true)notFound();
 return <>{children}</>;
}