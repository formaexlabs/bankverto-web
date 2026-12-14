import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {indiaCalendarDate} from '@/lib/india';
import {validCalendarDate} from '@/lib/transaction-filters';
import {formatCurrencyDisplay} from '@/lib/decimal-format';
import PageHeader from '@/app/components/PageHeader';
import TableFrame from '@/app/components/TableFrame';
import TransferReviewButton from './TransferReviewButton';
import {getPersonalCrossAccountCandidates} from '@/lib/cross-account-transfers';
type Pair={debitId:string;creditId:string;debitDate:string;creditDate:string;debitAccount:string;creditAccount:string;currency:string;amount:string;kind:'transfer'|'card_settlement';evidence:'shared_reference'|'transfer_label'|'amount_date_match'};
export default async function TransferReview({query}:{query:{from?:string;to?:string}}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="page"><Link href="/login">Sign in</Link></main>;
 const today=indiaCalendarDate();
 const from=query.from||new Date(Date.parse(today+'T00:00:00Z')-365*86400000).toISOString().slice(0,10),to=query.to||today;
 const valid=validCalendarDate(from)&&validCalendarDate(to)&&from<=to&&Date.parse(to)-Date.parse(from)<=366*86400000;
 const {data:workspaceId}=valid?await s.rpc('ensure_personal_workspace'):{data:null};
 const [result,crossCandidates]=valid
  ?await Promise.all([
    s.rpc('get_personal_transfer_suggestions',{p_from:from,p_to:to}),
    workspaceId?getPersonalCrossAccountCandidates(s,workspaceId,{from,to}).catch(()=>[]):Promise.resolve([]),
   ])
  :[null,[]];
 const rpcPairs=Array.isArray(result?.data?.pairs)?result.data.pairs as Pair[]:null;
 const mergedPairs=rpcPairs?[...rpcPairs]:[];
 const seenKeys=new Set(mergedPairs.map(p=>`${p.debitId}:${p.creditId}`));
 for(const cand of crossCandidates){
  const k=`${cand.debitId}:${cand.creditId}`;
  if(!seenKeys.has(k)){seenKeys.add(k);mergedPairs.push(cand);}
 }
 const pairs=rpcPairs?mergedPairs:(crossCandidates.length?crossCandidates:null);
 return <main className="shell dashboard transactions-page">
  <PageHeader iconKey="transactions"><div><h1>Transfer review</h1><p className="muted">Review automatically discovered pairs across your own assigned accounts.</p></div><Link className="btn" href="/accounts">Manage accounts</Link></PageHeader>
  <p className="status warn">Only unmatched pairs supported by a shared source reference or two transfer labels are listed. Confirm the real relationship; the system never changes an extracted amount or links a payment only because dates and amounts match.</p>
  <form className="workflow-form card" method="get" action="/transactions"><input type="hidden" name="tab" value="transfers"/><label>From<input name="from" type="date" defaultValue={from} required/></label><label>Through<input name="to" type="date" defaultValue={to} required/></label><button className="btn primary">Find transfer candidates</button></form>
  {!valid?<p role="alert" className="status warn">Choose a period of up to one year.</p>:result?.error||!pairs?<p role="alert" className="status warn">Transfer suggestions unavailable. Refresh and retry.</p>:!pairs.length?<div className="card empty-state"><h2>No clear transfer candidates</h2><p>Assign statements to their actual accounts and review categorization. Ambiguous pairs are omitted; you can still match transactions manually.</p><Link className="btn" href="/transactions">All transactions</Link></div>:<section className="card section-space"><h2>Possible matches</h2>{result?.data?.truncated&&<p className="muted">Showing the first 100 matches. Shorten the period for additional matches.</p>}
   <TableFrame label="Reviewable account transfers"><table className="mobile-card-table"><thead><tr>{['Money out','Money in','Amount','Evidence','Action'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{pairs.map(p=><tr key={p.debitId}><td data-label="Money out">{p.debitAccount}<small> {p.debitDate}</small></td><td data-label="Money in">{p.creditAccount}<small> {p.creditDate}</small></td><td data-label="Amount">{formatCurrencyDisplay(p.amount,p.currency)}</td><td data-label="Evidence">{p.evidence==='shared_reference'?'Shared printed reference':p.evidence==='transfer_label'?'Two transfer labels':'Opposite-sign match (±3 days)'}</td><td data-label="Action"><TransferReviewButton debitId={p.debitId} creditId={p.creditId} kind={p.kind}/></td></tr>)}</tbody></table></TableFrame></section>}
 </main>;
}
