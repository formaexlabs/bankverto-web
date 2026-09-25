import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';

export default async function MerchantMemory(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').limit(1).single();
 if(!workspace)return <main className="shell"><h1>Workspace not found</h1></main>;
 const {data:memory}=await supabase.from('merchant_memory').select('id,merchant_key,canonical_name,category_id,updated_at').eq('workspace_id',workspace.id).order('updated_at',{ascending:false});
 const {data:categories}=await supabase.from('categories').select('id,name').or(`workspace_id.is.null,workspace_id.eq.${workspace.id}`);
 const names=new Map((categories||[]).map(c=>[c.id,c.name]));
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:'flex',gap:10}}><Link className="btn" href="/transactions">Transactions</Link><Link className="btn primary" href="/upload">Upload</Link></div></nav>
 <div className="topline"><div><div className="eyebrow">Automation rules</div><h1>Merchant memory</h1><p className="muted">Saved merchant corrections are reused on future statements.</p></div></div>
 <div className="card"><table className="table"><thead><tr><th>Merchant key</th><th>Canonical name</th><th>Category</th><th>Updated</th></tr></thead><tbody>{(memory||[]).map(m=><tr key={m.id}><td>{m.merchant_key}</td><td>{m.canonical_name}</td><td>{names.get(m.category_id)||'Uncategorized'}</td><td>{new Date(m.updated_at).toLocaleString()}</td></tr>)}</tbody></table>{!(memory||[]).length&&<p className="muted">No merchant rules yet. Edit a merchant or category in Transactions to create one.</p>}</div>
 </main>
}
