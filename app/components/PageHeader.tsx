import {Children,cloneElement,isValidElement,type ReactNode} from 'react';
import {LayoutDashboard,Upload,Files,Users,ChartNoAxesCombined,Landmark,WalletCards,FileChartColumn,Settings2,LifeBuoy,ShieldCheck,BookOpen,Workflow,Receipt,ArrowLeftRight,MessageCircle,Repeat2} from 'lucide-react';

function text(node:ReactNode):string{return Children.toArray(node).map(child=>typeof child==='string'||typeof child==='number'?String(child):isValidElement<{children?:ReactNode}>(child)?text(child.props.children):'').join(' ')}
function pageIcon(title:string){
 if(/upload/i.test(title))return Upload;
 if(/invoice/i.test(title))return Receipt;
 if(/statement|document|\.pdf|\.csv|\.xlsx?/i.test(title))return Files;
 if(/client|practice overview/i.test(title))return Users;
 if(/analytic|coverage/i.test(title))return ChartNoAxesCombined;
 if(/report/i.test(title))return FileChartColumn;
 if(/account overview|financial accounts/i.test(title))return Landmark;
 if(/budget|billing|plans|usage/i.test(title))return WalletCards;
 if(/setting/i.test(title))return Settings2;
 if(/help|support/i.test(title))return LifeBuoy;
 if(/admin|diagnostic|audit/i.test(title))return ShieldCheck;
 if(/ledger/i.test(title))return BookOpen;
 if(/rule|memory/i.test(title))return Workflow;
 if(/transaction|reconcil/i.test(title))return ArrowLeftRight;
 if(/assistant/i.test(title))return MessageCircle;
 if(/subscription/i.test(title))return Repeat2;
 return LayoutDashboard;
}

/** One heading and action baseline for every workspace task. */
export default function PageHeader({children,className=''}:{children:ReactNode;className?:string}){
 return <header className={`page-header ${className}`.trim()}>{Children.map(children,(child,index)=>{
  if(index!==0||!isValidElement<{children?:ReactNode;className?:string}>(child)||child.type!=='div')return child;
  const heading=Children.toArray(child.props.children).find(item=>isValidElement(item)&&item.type==='h1');
  if(!isValidElement<{children?:ReactNode}>(heading))return child;
  const Icon=pageIcon(text(heading.props.children));
  return cloneElement(child,{className:[child.props.className,'page-header-copy'].filter(Boolean).join(' ')},<><span className="page-symbol" aria-hidden="true"><Icon size={26} strokeWidth={1.7}/></span>{child.props.children}</>);
 })}</header>;
}
