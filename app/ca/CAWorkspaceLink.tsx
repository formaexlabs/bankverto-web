"use client";
import NextLink from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ComponentProps,Suspense} from 'react';
import {caWorkspaceHref} from '@/lib/ca-navigation';

type Props=Omit<ComponentProps<typeof NextLink>,'href'>&{href:string};
function ScopedLink(props:Props){
  const params=useSearchParams();
  return <NextLink {...props} href={caWorkspaceHref(props.href,params.get('workspaceId'))}/>;
}
export default function CAWorkspaceLink(props:Props){
  return <Suspense fallback={<NextLink {...props}/>}><ScopedLink {...props}/></Suspense>;
}
