import TransactionsView from './TransactionsView';
import TransferReview from './TransferReview';

type Query={[key:string]:string|string[]|undefined};
const first=(value:string|string[]|undefined)=>Array.isArray(value)?value[0]:value;

/**
 * Server-paginated ledger (100 rows per page, explicit columns, filters applied in the database).
 * The cross-account transfer scan reads up to 1,000 rows, so it only runs for the transfers tab.
 */
export default async function TransactionsPage({searchParams}:{searchParams?:Promise<Query>}){
  const query=(await searchParams)??{};
  if(first(query.tab)==='transfers')return <TransferReview query={{from:first(query.from),to:first(query.to)}}/>;
  return <TransactionsView searchParams={Promise.resolve(query)}/>;
}
