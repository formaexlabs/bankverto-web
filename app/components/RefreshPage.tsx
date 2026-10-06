"use client";

import {useTransition} from "react";
import {useRouter} from "next/navigation";

export default function RefreshPage(){
 const router=useRouter();
 const [pending,startTransition]=useTransition();
 return <button className="btn" type="button" disabled={pending} aria-busy={pending} onClick={()=>startTransition(()=>router.refresh())}>{pending?"Refreshing…":"Refresh overview"}</button>;
}
