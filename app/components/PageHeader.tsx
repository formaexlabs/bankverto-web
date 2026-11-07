import {Children,cloneElement,isValidElement,type ReactNode} from 'react';
import {productIcons,type ProductIconKey} from './icons/iconRegistry';

/** Page symbols are bound to product capabilities, never guessed from headings. */
export default function PageHeader({children,className='',iconKey='overview'}:{children:ReactNode;className?:string;iconKey?:ProductIconKey}){
 const Icon=productIcons[iconKey];
 return <header className={`page-header ${className}`.trim()}>{Children.map(children,(child,index)=>{
  if(index!==0||!isValidElement<{children?:ReactNode;className?:string}>(child)||child.type!=='div')return child;
  const heading=Children.toArray(child.props.children).find(item=>isValidElement(item)&&item.type==='h1');
  if(!isValidElement<{children?:ReactNode}>(heading))return child;
  return cloneElement(child,{className:[child.props.className,'page-header-copy'].filter(Boolean).join(' ')},<><span className="page-symbol" aria-hidden="true"><Icon size={22} strokeWidth={1.8}/></span>{child.props.children}</>);
 })}</header>;
}
