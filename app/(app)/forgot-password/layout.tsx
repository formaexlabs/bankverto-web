import type {Metadata} from 'next';
export const metadata:Metadata={
 title:'Password recovery | Bankverto',
 description:'Request a password reset link for your Bankverto account.',
 robots:{index:false,follow:false},
};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
