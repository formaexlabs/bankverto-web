'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {Search,X,ArrowUpRight} from 'lucide-react';
import styles from './WorkspaceCommand.module.css';
export type CommandDestination={label:string;href:string};
export default function WorkspaceCommand({destinations,onOpen}:{destinations:CommandDestination[];onOpen:()=>void}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),input=useRef<HTMLInputElement>(null);
 const titleId=useId(),searchId=useId(),dialogId=useId();
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const visible=destinations.filter(item=>words.every(word=>item.label.toLowerCase().includes(word)));
 const openAction=useRef(onOpen);useEffect(()=>{openAction.current=onOpen},[onOpen]);
 useEffect(()=>{
  const shortcut=(event:KeyboardEvent)=>{
   if(event.defaultPrevented)return;
   if(!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=='k'||event.altKey)return;
   if(document.querySelector('dialog[open],[role="alertdialog"]')&&!dialog.current?.open)return;
   event.preventDefault();setQuery('');openAction.current();setOpen(current=>!current);
  };
  window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
 },[]);
 useEffect(()=>{
  if(!open||!dialog.current)return;
  const element=dialog.current,target=trigger.current;element.showModal();input.current?.focus();
  return()=>{element.close();if(!target?.isConnected)return;if(target.getClientRects().length)target.focus();else document.querySelector<HTMLButtonElement>('.mobile-menu-button')?.focus()};
 },[open]);
 function move(event:React.KeyboardEvent){
  if(!dialog.current||event.nativeEvent.isComposing)return;
  const links=[...dialog.current.querySelectorAll<HTMLAnchorElement>('[data-command-link]')];
  const current=links.indexOf(document.activeElement as HTMLAnchorElement);
  const searching=document.activeElement===input.current;
  if(!searching&&current<0)return;
  if(event.key==='Enter'&&searching&&links.length){event.preventDefault();links[0]?.click();return}
  if(!['ArrowDown','ArrowUp'].includes(event.key)||!links.length)return;
  event.preventDefault();
  if(current===0&&event.key==='ArrowUp'||current===links.length-1&&event.key==='ArrowDown'){input.current?.focus();return}
  const next=current<0?(event.key==='ArrowDown'?0:links.length-1):current+(event.key==='ArrowDown'?1:-1);
  links[next]?.focus();
 }
 return <><button type="button" className={styles.trigger} ref={trigger} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?dialogId:undefined} onClick={()=>{setQuery('');onOpen();setOpen(true)}}><Search size={15} aria-hidden="true"/><span>Find a page</span><kbd>⌘ / Ctrl K</kbd></button>
 {open&&createPortal(<dialog id={dialogId} ref={dialog} className={styles.dialog} aria-labelledby={titleId} onCancel={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)setOpen(false)}}} onKeyDown={move}>
  <div className={styles.heading}><h2 id={titleId}>Find a page</h2><button type="button" aria-label="Close page search" onClick={()=>setOpen(false)}><X size={18} aria-hidden="true"/></button></div>
  <label className={styles.search} htmlFor={searchId}><Search size={18} aria-hidden="true"/><span className="sr-only">Search workspace pages</span><input id={searchId} ref={input} value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search pages…" autoComplete="off"/></label>
  <div className={styles.resultHeading}><span>Workspace pages</span><span role="status" aria-live="polite">{visible.length} {visible.length===1?'result':'results'}</span></div>
  <nav className={styles.results} aria-label="Page search results">{visible.length?<ul>{visible.map(item=><li key={item.href}><Link data-command-link href={item.href} onClick={()=>setOpen(false)}><span>{item.label}</span><ArrowUpRight size={16} aria-hidden="true"/></Link></li>)}</ul>:<p>No pages match “{query}”. Try another name.</p>}</nav>
  <p className={styles.footnote}>↑ ↓ Navigate · Enter Open · Esc Close</p>
 </dialog>,document.body)}</>;
}
