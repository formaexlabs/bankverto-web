import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import TransactionTable from './TransactionTable';

export default async function Transactions(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).limit(1).single();
 const {data:rows}=workspace?await supabase.from('transactions').select('id,transaction_date,merchant_name,merchant_raw,description,amount,currency,direction,confidence,review_required,category_id').eq('workspace_id',workspace.id).order('transaction_date',{ascending:false}).limit(1000):{data:[]};
 return <main className='shell dashboard'>
  <nav className='nav'><Link className='brand' href='/'>Bank<span>verto</span></Link><div style={{display:'flex',gap:10}}><a className='btn' href='/api/export/csv'>Export CSV</a><a className='btn' href='/api/export/ca'>CA Ledger</a><a className='btn' href='/api/export/xlsx'>Excel</a><Link className='btn primary' href='/upload'>Upload</Link></div></nav>
  <div className='topline'><div><div className='eyebrow'>Verified ledger</div><h1>Transactions</h1></div></div>
  <div className='card' style={{overflowX:'auto'}}><TransactionTable initialRows={rows||[]}/></div>
 </main>
}