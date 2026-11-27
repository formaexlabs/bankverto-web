"use client";
import NextLink from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ComponentProps,Suspense} from 'react';
import {caWorkspaceHref} from '@/lib/ca-navigation';

type Props=Omit<ComponentProps<typeof NextLink>,'href'>&{href:string};
function ScopedLink(props:Props){
  const params=useSearchParams();
  const scoped=caWorkspaceHref(props.href,params.get('workspaceId'));
  if(!scoped.startsWith('/ca')||!params.get('clientId'))return <NextLink {...props} href={scoped}/>;
  const url=new URL(scoped,'https://bankverto.invalid');
  if(!url.searchParams.has('clientId'))url.searchParams.set('clientId',params.get('clientId')!);
  return <NextLink {...props} href={url.pathname+url.search+url.hash}/>;
}
export default function CAWorkspaceLink(props:Props){
  return <Suspense fallback={<NextLink {...props}/>}><ScopedLink {...props}/></Suspense>;
}
