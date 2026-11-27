import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Analytics from './AnalyticsView';
import Reports from '../reports/ReportsView';
const tabs=[['insights','Cash flow & categories'],['reports','Financial reports & export']] as const;
type Query=Awaited<Parameters<typeof Analytics>[0]['searchParams']>&{tab?:string};
export default async function AnalyticsPage({searchParams}:{searchParams:Promise<Query>}){
  const query=await searchParams,tab=query.tab==='reports'?'reports':'insights';
  return <><WorkbenchTabs label="Analytics and reports" path="/analytics" tabs={tabs} active={tab} query={query}/>{tab==='reports'?<Reports searchParams={searchParams}/>:<Analytics searchParams={searchParams}/>}</>;
}
