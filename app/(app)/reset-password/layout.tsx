import type {Metadata} from 'next';
export const metadata:Metadata={
 title:'Reset password | Bankverto',
 description:'Choose a new password for your Bankverto account.',
 robots:{index:false,follow:false},
};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
