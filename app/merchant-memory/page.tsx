import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import AppNav from '../components/AppNav';

export default async function MerchantMemory(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className="shell"><AppNav/><div className="card" style={{marginTop:48}}><h1>Workspace unavailable</h1><Link className="btn" href="/workspaces">View workspaces</Link></div></main>;
 const {data:memory}=await supabase.from('merchant_memory').select('id,merchant_key,canonical_name,category_id,updated_at').eq('workspace_id',workspaceId).order('updated_at',{ascending:false});
 const {data:categories}=await supabase.from('categories').select('id,name').or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`);
 const names=new Map((categories||[]).map(c=>[c.id,c.name]));
 return <main className="shell dashboard"><AppNav/>
 <div className="topline"><div><div className="eyebrow">Automation rules</div><h1>Merchant memory</h1><p className="muted">Saved merchant corrections are reused on future statements.</p></div></div>
 <div className="card">{(memory||[]).length?<div className="table-wrap"><table className="table"><thead><tr><th>Merchant key</th><th>Canonical name</th><th>Category</th><th>Updated</th></tr></thead><tbody>{(memory||[]).map(m=><tr key={m.id}><td>{m.merchant_key}</td><td>{m.canonical_name}</td><td>{names.get(m.category_id)||'Uncategorized'}</td><td>{new Date(m.updated_at).toLocaleString()}</td></tr>)}</tbody></table></div>:<p className="muted">No merchant rules yet. Edit a merchant or category in Transactions to create one.</p>}</div>
 </main>
}
