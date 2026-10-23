'use client';

import {useId,useState,type ReactNode} from 'react';
import ActionIcon from './ActionIcon';

/** Desktop filters stay visible; phone users can reach records before opening them.
 * Keep the fields mounted so collapsing never discards an unsaved filter value. */
export default function FilterPanel({children,active=false,invalid=false}:{children:ReactNode;active?:boolean;invalid?:boolean}){
 const [open,setOpen]=useState(false);
 const expanded=invalid||open;
 const id=useId();
 return <div className="filter-panel">
  <button type="button" className="filter-toggle" aria-expanded={expanded} aria-controls={id} onClick={()=>setOpen(value=>!value)}>
   <ActionIcon name="filters"/><span>Filters{active&&<small>Applied</small>}</span><ActionIcon name="disclosure"/>
  </button>
  <div className="filter-panel-body" id={id} hidden={!expanded}>{children}</div>
 </div>;
}
