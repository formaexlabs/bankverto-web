import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Transactions from './TransactionsView';
import Statements from '../statements/StatementsView';
import MerchantMemory from '../merchant-memory/MerchantMemoryView';
import TransferReview from './TransferReview';
const tabs=[['transactions','All transactions'],['statements','Statements'],['transfers','Transfer review'],['merchants','Merchant rules']] as const;
type Props=Parameters<typeof Transactions>[0];
export default async function TransactionsPage({searchParams}:Props){
  const query=await searchParams;
  const tab='tab' in query&&typeof query.tab==='string'&&tabs.some(([key])=>key===query.tab)?query.tab:'transactions';
  return <><WorkbenchTabs label="Transaction records" path="/transactions" tabs={tabs} active={tab} query={query}/>{tab==='statements'?<Statements searchParams={Promise.resolve(query)}/>:tab==='merchants'?<MerchantMemory/>:tab==='transfers'?<TransferReview query={query}/>:<Transactions searchParams={searchParams}/>}</>;
}
