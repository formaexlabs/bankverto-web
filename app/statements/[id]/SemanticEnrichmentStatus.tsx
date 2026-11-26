'use client';

import {useState,useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {startVisiblePolling} from '@/lib/visible-polling';

export type SemanticStatus={state:'pending'|'leased'|'running'|'done'|'interrupted';version:string;consented:boolean;uncertain:number;skipped:number};

export default function SemanticEnrichmentStatus({documentId,status,locked}:{documentId:string;status:SemanticStatus;locked:boolean}){
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const active=['pending','leased','running'].includes(status.state)&&status.consented&&!locked;
  useEffect(()=>{if(active)return startVisiblePolling(()=>router.refresh(),10000);},[active,router]);
  async function resume(){
    if(busy||locked||!status.consented||status.state!=='interrupted')return;
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/statement-semantic-recovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,version:status.version}),signal:AbortSignal.timeout(15000)});
      if(!response.ok){const result=await response.json().catch(()=>null);throw Error(typeof result?.error==='string'?result.error:'Could not resume enrichment. Refresh and try again.');}
      router.refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not resume enrichment.');}finally{setBusy(false);}
  }
  return <section className="panel" aria-label="Transaction description enrichment">
    <h2>Transaction descriptions and categories</h2>
    <p role="status" className="muted">{!status.consented?'Enrichment is paused because current processing consent is unavailable.':status.state==='interrupted'?'Optional enrichment was interrupted. Your extracted financial transactions are intact.':status.state==='done'?'Enrichment finished. Check suggested descriptions and categories before relying on them.':'Enrichment is queued or in progress. Transactions remain available while it runs.'}</p>
    {status.skipped>0&&<p className="field-hint">{status.skipped} previously attempted rows were skipped to avoid repeating an uncertain AI request. They remain available for manual review.</p>}
    {status.state==='interrupted'&&status.consented&&!locked&&<><p className="field-hint">Continue only the untouched rows. {status.uncertain>0?status.uncertain+' uncertain rows will be skipped and kept for manual review.':'No uncertain rows need skipping.'} This will not reprocess your statement or change amounts.</p><button type="button" className="btn small" onClick={resume} disabled={busy}>{busy?'Resuming…':'Continue remaining enrichment'}</button></>}
    {error&&<p role="alert" className="field-hint">{error}</p>}
  </section>;
}
