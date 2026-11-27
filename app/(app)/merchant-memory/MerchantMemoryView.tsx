import PageHeader from '@/app/components/PageHeader';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import MerchantMemoryTable from './MerchantMemoryTable';

export default async function MerchantMemory(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className="shell"><div className="card section-space"><h1>Workspace unavailable</h1><Link className="btn" href="/workspaces?choose=1">View workspaces</Link></div></main>;
 const {data:memory,error:memoryError}=await supabase.from('merchant_memory').select('id,merchant_key,canonical_name,category_id,updated_at').eq('workspace_id',workspaceId).order('updated_at',{ascending:false});
 const {data:categories,error:categoriesError}=await supabase.from('categories').select('id,name').or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`);
 if(memoryError||categoriesError||!Array.isArray(memory)||!Array.isArray(categories))return <main className="shell dashboard"><PageHeader iconKey="merchantMemory"><div><h1>Merchant memory</h1><p className="muted">Review saved name and category corrections.</p></div></PageHeader><section className="card section-space" role="alert"><h2>Saved corrections unavailable</h2><p className="muted">Your merchant corrections and category choices could not be verified. No corrections have been changed.</p><Link className="btn" href="/transactions?tab=merchants">Retry loading corrections</Link></section></main>;
 return <main className="shell dashboard">
 <PageHeader iconKey="merchantMemory"><div><h1>Merchant memory</h1><p className="muted">Manage saved corrections for merchant names and categories. Deleting a rule leaves existing transactions and original bank descriptions unchanged.</p></div><Link className="btn" href="/transactions">Open transactions</Link></PageHeader>
 <MerchantMemoryTable initialRules={(memory||[]) as any[]} categories={(categories||[]) as any[]}/>
 </main>
}

