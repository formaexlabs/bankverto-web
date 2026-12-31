import type {Metadata} from 'next';
export const metadata:Metadata={
 title:'Sign in | Bankverto',
 description:'Sign in to your Bankverto Personal Finance or CA Workspace account.',
 robots:{index:false,follow:false},
};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
