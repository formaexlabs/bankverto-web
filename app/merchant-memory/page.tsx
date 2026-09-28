import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import AppNav from '../components/AppNav';
import MerchantMemoryTable from './MerchantMemoryTable';

export default async function MerchantMemory(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className="shell"><AppNav/><div className="card" style={{marginTop:48}}><h1>Workspace unavailable</h1><Link className="btn" href="/workspaces">View workspaces</Link></div></main>;
 const {data:memory}=await supabase.from('merchant_memory').select('id,merchant_key,canonical_name,category_id,updated_at').eq('workspace_id',workspaceId).order('updated_at',{ascending:false});
 const {data:categories}=await supabase.from('categories').select('id,name').or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`);
 return <main className="shell dashboard"><AppNav/>
 <div className="topline"><div><div className="eyebrow">Automation rules</div><h1>Merchant memory</h1><p className="muted">Review, edit or remove reusable merchant corrections. Existing source narration and historical transaction evidence are never rewritten by deleting a rule.</p></div><Link className="btn" href="/transactions">Open transactions</Link></div>
 <MerchantMemoryTable initialRules={(memory||[]) as any[]} categories={(categories||[]) as any[]}/>
 </main>
}
