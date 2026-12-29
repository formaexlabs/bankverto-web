import {liveBillingReadiness} from '@/lib/billing-readiness';
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import Link from 'next/link';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {billingDestination} from '@/lib/upgrade-routing';
import {UPGRADE_TERMS,planTier} from '@/lib/checkout-state';
import PricingCheckout from '../(public)/pricing/PricingCheckout';
import '@/app/(public)/pricing/PricingRules.css';

export default async function WorkspaceUpgrade({family,requestedWorkspace}:{family:'personal'|'ca';requestedWorkspace?:string}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)redirect('/login?next='+encodeURIComponent(billingDestination(family,requestedWorkspace,'plans')));
 let workspaceId='',workspaceName='',currentCode='',canPurchase=true,usageError=false;
 if(family==='ca'){
  const requested=requestedWorkspace||(await cookies()).get('bankverto_ca_workspace')?.value;
  const {data:memberships,error}=await s.rpc('get_user_ca_workspaces');
  if(error)return <main className="page ca-page"><h1>Upgrades could not load</h1><p role="alert">Refresh the page to try again.</p></main>;
  const workspace=requested?(memberships||[]).find((w:any)=>w.workspace_id===requested):(memberships||[]).find((w:any)=>['owner','admin'].includes(w.role));
  if(!workspace||!['owner','admin'].includes(workspace.role))return <main className="page ca-page"><h1>Upgrade access unavailable</h1><p>Choose a practice you manage to view its plans.</p><Link className="btn" href="/workspaces?choose=1">Choose workspace</Link></main>;
  workspaceId=workspace.workspace_id;workspaceName=workspace.workspace_name;
  const {data:owned}=await s.from('workspaces').select('id').eq('id',workspaceId).eq('owner_id',user.id).maybeSingle();
  canPurchase=Boolean(owned);
  const {data,error:usage}=await s.rpc('get_ca_workspace_usage',{p_workspace_id:workspaceId});
  usageError=Boolean(usage);currentCode=data?.[0]?.plan_code||'ca_free';
 }else{
  const {data,error:usage}=await s.rpc('get_effective_personal_entitlements',{p_user_id:user.id});
  usageError=Boolean(usage);currentCode=data?.[0]?.plan_code||'personal_free';
 }
 const [plans,packs]=await Promise.all([
  s.from('billing_plans').select('code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,active,razorpay_plan_id').eq('family',family).neq('code','ca_enterprise').order('sort_order'),
  s.from('payg_packs').select('code,name,pages,amount_inr_paise,workspace_type,active').eq('active',true).eq('workspace_type',family).order('sort_order'),
 ]);
 const paymentReady=liveBillingReadiness().ready;
 return <main className={'page workspace-upgrade '+(family==='ca'?'ca-page ':'')+styles.desk+' '+styles.billingDesk}><PageHeader iconKey="billing" className={styles.header}><div><h1>{family==='ca'?'CA plans':'Personal Finance plans'}</h1><p className="muted">{family==='ca'?`Compare plans and extra-page options for ${workspaceName}.`:'Compare Personal Finance features, limits and prices.'}</p></div><Link className="btn" href={billingDestination(family,workspaceId)}>Back to billing</Link></PageHeader>
 <div className={styles.planContext}><div><strong>{family==='ca'?workspaceName:'Personal Finance'}</strong><small>Plans apply only to this workspace.</small></div><span>{usageError?'Current plan unavailable':'Current plan: '+currentCode.replace(/^(personal|ca)_/,'').replaceAll('_',' ')}</span></div>
 {canPurchase&&!usageError&&planTier(currentCode)>0&&planTier(currentCode)<planTier(family==='ca'?'ca_firm':'personal_pro')&&<p className="status">{UPGRADE_TERMS}</p>}
 {!canPurchase&&<p className="status">The practice owner manages purchases. You can compare plans here.</p>}
 {plans.error||packs.error||usageError?<p role="alert" className="status warn">Upgrades could not load. Refresh to try again.</p>:<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} lockedFamily={family} lockedWorkspaceId={workspaceId||undefined} currentPlanCode={currentCode} canPurchase={canPurchase} paymentReady={paymentReady}/>}
 </main>;
}
