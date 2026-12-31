import type {Metadata} from "next";
export const metadata:Metadata={
 title:"Support & Privacy Requests | Bankverto",
 description:"Contact Bankverto for account help, correction and deletion requests, statement support, billing questions and consumer grievances.",
 robots:{index:false,follow:false},
};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
