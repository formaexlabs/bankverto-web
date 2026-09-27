import AppNav from '../components/AppNav';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import TransactionTable from './TransactionTable';

export default async function Transactions(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className='shell'><AppNav/><div className='card' style={{marginTop:48}}><h1>Workspace unavailable</h1><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;
 const {data:rows}=await supabase.from('transactions').select('id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,source_page,source_row,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,amount,currency,direction,confidence,review_required,category_id,category_source,category_confidence,category_review_required,category_rationale,transaction_label,transaction_type,payment_rail,identity_type').eq('workspace_id',workspaceId).order('transaction_date',{ascending:false}).order('statement_sequence',{ascending:false}).limit(1000);
 return <main className='shell dashboard'>
  <AppNav />
  <div className='topline'><div><div className='eyebrow'>Verified ledger</div><h1>Transactions</h1><p className='muted'>Plain-English transaction meaning, evidence-backed names, and the untouched bank narration in one audit trail.</p></div><Link className='btn' href='/merchant-memory'>Saved merchant corrections ↗</Link></div>
  <div className='card' style={{overflowX:'auto'}}><TransactionTable initialRows={rows||[]}/></div>
 </main>
}
