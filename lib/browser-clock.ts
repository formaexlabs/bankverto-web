'use client';
import {useSyncExternalStore} from 'react';

const listeners=new Set<()=>void>();
let now=Date.now();
let timer:ReturnType<typeof setInterval>|undefined;
function subscribe(listener:()=>void){
 listeners.add(listener);
 if(!timer){
  now=Date.now();
  timer=setInterval(()=>{now=Date.now();for(const notify of listeners)notify()},30000);
 }
 return ()=>{listeners.delete(listener);if(!listeners.size&&timer){clearInterval(timer);timer=undefined}};
}
const snapshot=()=>now;
const serverSnapshot=()=>null;
export function useBrowserClock(){return useSyncExternalStore(subscribe,snapshot,serverSnapshot)}
