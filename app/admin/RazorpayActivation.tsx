'use client';
import {useCallback,useEffect,useState} from 'react';

type Status={
 legalDisclosures:{ready:boolean;missing:string[]};
 productionArrangements:{ready:boolean;missing:string[]};
 checkoutConfiguration:{ready:boolean;missing:string[]};
 apiConfigured:boolean;
 mode:'live'|'test'|'invalid'|'missing';
 webhookConfigured:boolean;
 serverDatabaseConfigured:boolean;
 providerReachable:boolean;
 financialProcessingConfigured:boolean;
 readyForSync:boolean;
 activated:boolean;
 plans:{total:number;configured:number;active:number};
 payg:{total:number;active:number};
 webhook:{endpoint:string;events:string[]};
};

export default function RazorpayActivation(){
 const [status,setStatus]=useState<Status|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');

 const refreshData=useCallback(()=>{
return fetch('/api/billing/admin-status',{cache:'no-store',signal:AbortSignal.timeout(30000)}).then(async (r)=>{
const d=await r.json();
if(!r.ok)throw Error(d.error||'Could not load Razorpay readiness.');
setError('');
setStatus(d);
}).catch(e=>{setError(e instanceof Error?e.message:'Could not load Razorpay readiness.')});},[]);
 const refresh=(...args:Parameters<typeof refreshData>)=>{return refreshData(...args)};

 useEffect(()=>{void refreshData()},[refreshData]);

 async function sync(){
  if(busy)return;
  setBusy(true);setError('');setMessage('');
  try{
   const r=await fetch('/api/billing/sync-plans',{method:'POST',signal:AbortSignal.timeout(60000)});
   const d=await r.json();
   if(!r.ok)throw Error(d.error||'Razorpay plan synchronization failed.');
   setMessage(`Razorpay synchronized. ${d.total||10} paid plans verified and Bankverto billing activated.`);
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'Razorpay plan synchronization failed.')}
  finally{setBusy(false)}
 }

 const pill=(ok:boolean,label:string)=><span className={`status ${ok?'ok':'warn'}`} style={{display:'inline-block',marginRight:8,marginBottom:8}}>{label}: {ok?'Ready':'Pending'}</span>;

 return <section className="card" style={{marginTop:18}}>
  <div className="topline" style={{alignItems:'flex-start'}}>
   <div>

    <h2>Razorpay production activation</h2>
    <p className="muted">Secrets remain server-side. This panel exposes readiness only and can synchronize the provider catalog after credentials and webhook signing are configured.</p>
   </div>
   <button className="btn primary" onClick={sync} disabled={busy||!status?.readyForSync||status?.activated}>
    {busy?'Synchronizing…':status?.activated?'Activated':'Synchronize & activate'}
   </button>
  </div>
  {status&&<div style={{marginTop:14}}>
   <div>{pill(status.apiConfigured,'API credentials')}{pill(status.mode==='live','Live payment environment')}{pill(status.webhookConfigured,'Webhook secret')}{pill(status.serverDatabaseConfigured,'Trusted billing bridge')}{pill(status.providerReachable,'Provider connection')}{pill(status.financialProcessingConfigured,'Statement processing')}{pill(status.checkoutConfiguration.ready,'Checkout configuration')}</div>
   {status.mode==='test'&&<p className="status warn">Test-mode Razorpay keys cannot activate production plans. Use a separate staging catalog and test webhook target, not the live Supabase project.</p>}
   {!status.checkoutConfiguration.ready&&<p className="muted">Checkout configuration: {status.checkoutConfiguration.missing.join(', ')}.</p>}
   {!status.productionArrangements.ready&&<details><summary>Operator records</summary><p className="muted">Unconfirmed records: {status.productionArrangements.missing.join(', ')}. These records are separate from technical checkout availability; this panel does not certify them.</p></details>}
   <div className="grid grid3" style={{marginTop:10}}>
    <div><div className="eyebrow">Plan IDs</div><div className="metric">{status.plans.configured}/{status.plans.total}</div></div>
    <div><div className="eyebrow">Paid plans active</div><div className="metric">{status.plans.active}/{status.plans.total}</div></div>
    <div><div className="eyebrow">PAYG packs active</div><div className="metric">{status.payg.active}/{status.payg.total}</div></div>
   </div>
   <div style={{marginTop:18}}>
    <div className="eyebrow">Webhook endpoint</div>
    <code style={{display:'block',overflowWrap:'anywhere'}}>{status.webhook.endpoint}</code>
    <p className="muted" style={{marginTop:8}}>Subscribe this endpoint to: {status.webhook.events.join(', ')}.</p>
   </div>
  </div>}
  {message&&<p className="status ok" style={{marginTop:12}}>{message}</p>}
  {error&&<p className="status warn" role="alert" style={{marginTop:12}}>{error}</p>}
 </section>;
}
