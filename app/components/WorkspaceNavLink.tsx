"use client";

import Link from "next/link";
import {useState,type ComponentProps} from "react";

// Keep the usual shell prefetch. Fetch the full dynamic page only when the
// user points to, focuses or touches its link, rather than querying every tool.
export default function WorkspaceNavLink(props:ComponentProps<typeof Link>){
 const [intent,setIntent]=useState(false);
 return <Link {...props} prefetch={intent?true:null}
  onMouseEnter={event=>{setIntent(true);props.onMouseEnter?.(event)}}
  onFocus={event=>{setIntent(true);props.onFocus?.(event)}}
  onTouchStart={event=>{setIntent(true);props.onTouchStart?.(event)}}/>;
}
