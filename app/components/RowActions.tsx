'use client';

import ActionIcon from './ActionIcon';
import {useRef,type ReactNode} from 'react';

/** Native disclosure: Tab reaches every action; Escape returns to its trigger. */
export default function RowActions({children,label='More actions'}:{children:ReactNode;label?:string}){
 const disclosure=useRef<HTMLDetailsElement>(null);
 return <details ref={disclosure} className="row-more" onKeyDown={event=>{
  // A confirmation dialog is portalled outside the disclosure and owns Escape.
  if(event.key!=='Escape'||!disclosure.current?.contains(event.target as Node))return;
  event.stopPropagation();event.preventDefault();
  if(disclosure.current){disclosure.current.open=false;disclosure.current.querySelector('summary')?.focus()}
 }}><summary style={{listStyle:'none'}}>{label}<ActionIcon name="disclosure"/></summary><div className="row-more-content">{children}</div></details>;
}
