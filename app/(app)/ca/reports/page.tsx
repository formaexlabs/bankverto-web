import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Reports from './ReportsView';
import Audit from '../audit/AuditView';
import FinancialReport from './FinancialReport';
import styles from './CAReports.module.css';
const tabs=[['reports','Practice reports'],['financial','Bank activity & invoice aging'],['activity','Activity history']] as const;
export default async function ReportsPage({searchParams}:{searchParams:Promise<{tab?:string;workspaceId?:string;clientId?:string;from?:string;to?:string;month?:string;currency?:string;detailPage?:string}>}){
  const query=await searchParams,tab=query.tab==='activity'?'activity':query.tab==='financial'?'financial':'reports';
  return <div className={styles.workspace}><WorkbenchTabs label="Practice reporting" path="/ca/reports" tabs={tabs} active={tab} query={query}/>{tab==='activity'?<Audit/>:tab==='financial'?<FinancialReport query={query}/>:<Reports searchParams={searchParams}/>}</div>;
}
