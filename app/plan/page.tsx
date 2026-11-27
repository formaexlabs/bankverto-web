import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Budgets from '../budgets/page';
import Subscriptions from '../subscriptions/page';
const tabs=[['budgets','Budgets & goals'],['subscriptions','Subscriptions']] as const;
export default async function PlanPage({searchParams}:{searchParams:Promise<{tab?:string}>}){
  const query=await searchParams,tab=query.tab==='subscriptions'?'subscriptions':'budgets';
  return <><WorkbenchTabs label="Personal planning" path="/plan" tabs={tabs} active={tab} query={query}/>{tab==='subscriptions'?<Subscriptions/>:<Budgets/>}</>;
}
