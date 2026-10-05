"use client";

import {useEffect,useId} from "react";

/** Keep route feedback active until streamed content replaces its skeleton. */
export default function LoadingSignal(){
 const id=useId();
 useEffect(()=>{
  document.dispatchEvent(new CustomEvent("bankverto:route-loading",{detail:{id,loading:true}}));
  return()=>{document.dispatchEvent(new CustomEvent("bankverto:route-loading",{detail:{id,loading:false}}))};
 },[id]);
 return null;
}
