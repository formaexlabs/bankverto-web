import Link from 'next/link';

export default function WorkbenchTabs({label,path,tabs,active,query}:{label:string;path:string;tabs:readonly (readonly [string,string])[];active:string;query:Record<string,string|string[]|undefined>}){
  return <nav className="workbench-tabs" aria-label={label}>
    {tabs.map(([key,title])=>{
      const params=new URLSearchParams();
      for(const [name,value] of Object.entries(query))if(typeof value==='string'&&(['workspaceId','clientId'].includes(name)||(['/analytics','/ca/reports'].includes(path)&&['from','to','currency'].includes(name))))params.set(name,value);
      params.set('tab',key);
      return <Link key={key} href={path+'?'+params.toString()} aria-current={active===key?'page':undefined}>{title}</Link>;
    })}
  </nav>;
}
