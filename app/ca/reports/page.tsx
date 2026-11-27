import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Reports from './ReportsView';
import Audit from '../audit/page';
const tabs=[['reports','Practice reports'],['activity','Activity history']] as const;
export default async function ReportsPage({searchParams}:{searchParams:Promise<{tab?:string;workspaceId?:string;clientId?:string}>}){
  const query=await searchParams,tab=query.tab==='activity'?'activity':'reports';
  return <><WorkbenchTabs label="Practice reporting" path="/ca/reports" tabs={tabs} active={tab} query={query}/>{tab==='activity'?<Audit/>:<Reports searchParams={searchParams}/>}</>;
}
