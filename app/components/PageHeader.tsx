import type {ReactNode} from 'react';

/** One heading and action baseline for every workspace task. */
export default function PageHeader({children,className=''}:{children:ReactNode;className?:string}){
 return <header className={`page-header ${className}`.trim()}>{children}</header>;
}
