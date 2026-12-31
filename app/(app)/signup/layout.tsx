import type {Metadata} from 'next';
export const metadata:Metadata={
 title:'Create account | Bankverto',
 description:'Create a free Bankverto account for Personal Finance or CA Workspace statement conversion.',
 robots:{index:false,follow:false},
};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
