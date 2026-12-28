'use client';

import {useState,useEffect,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {startVisiblePolling} from '@/lib/visible-polling';
import {createClient} from '@/lib/supabase/browser';

export type SemanticStatus={
  state:'pending'|'leased'|'running'|'done'|'interrupted';
  version:string;
  consented:boolean;
  uncertain:number;
  skipped:number;
  remaining?:number;
  lastErrorCode?:string|null;
  lastErrorStage?:string|null;
  lastHttpStatus?:number|null;
  resumeCount?:number;
};

export type SemanticControllerState={
  active:boolean;
  pending:boolean;
  busy:boolean;
  isPending:boolean;
  error:string;
  remainingRows:number|null;
  retriesExhausted:boolean;
  temporaryServiceIssue:boolean;
  resume:()=>Promise<void>;
};

export default function SemanticEnrichmentStatus({documentId,status,locked,render}:{documentId:string;status:SemanticStatus;locked:boolean;render?:(controller:SemanticControllerState)=>React.ReactNode}){
  const router=useRouter();
  const [isPending,startTransition]=useTransition();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const pending=busy||isPending;
  const active=['pending','leased','running'].includes(status.state)&&status.consented&&!locked;
  // Ask only for the status while categorising; re-render the whole statement once it ends.
  useEffect(()=>{
    if(!active)return;
    const supabase=createClient();
    return startVisiblePolling(async()=>{
      const {data}=await supabase.rpc('get_statement_semantic_status',{p_document_id:documentId});
      if(data?.state==='done'||data?.state==='interrupted')startTransition(()=>{router.refresh();});
    },10000);
  },[active,documentId,router]);
  async function resume(){
    if(pending||locked||!status.consented||status.state!=='interrupted')return;
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/statement-semantic-recovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,version:status.version}),signal:AbortSignal.timeout(15000)});
      if(!response.ok){const result=await response.json().catch(()=>null);throw Error(typeof result?.error==='string'?result.error:'Could not resume enrichment. Refresh and try again.');}
      startTransition(()=>{router.refresh();});
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not resume enrichment.');}finally{setBusy(false);}
  }
  const remainingRows=typeof status.remaining==='number'&&status.remaining>0?status.remaining:null;
  const retriesExhausted=status.state==='interrupted'&&(status.resumeCount??0)>=5;
  const temporaryServiceIssue=status.state==='interrupted'&&(
    status.lastHttpStatus===429||
    status.lastHttpStatus===503||
    status.lastErrorCode==='provider_rate_limited'||
    status.lastErrorCode==='provider_timeout'||
    status.lastErrorCode==='provider_unavailable'
  );
  if(render){
    return <>{render({active,pending,busy,isPending,error,remainingRows,retriesExhausted,temporaryServiceIssue,resume})}</>;
  }
  const badge = !status.consented
    ? { cls: 'workspace-pill grey', label: 'Paused' }
    : status.state === 'done'
      ? { cls: 'workspace-pill green', label: 'Ready' }
      : status.state === 'interrupted'
        ? { cls: 'workspace-pill lemon', label: 'Paused' }
        : { cls: 'workspace-pill lemon', label: 'AI refining…' };

  return (
    <section
      className="workspace-card"
      aria-label="Transaction description enrichment"
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Transaction descriptions &amp; categories</h2>
        <span className={badge.cls}>{badge.label}</span>
      </div>
      <p role="status" className="muted" style={{ margin: 0, fontSize: 14 }}>
        {!status.consented
          ? 'Automatic categorisation is paused because AI processing consent is off.'
          : status.state === 'interrupted'
            ? retriesExhausted
              ? 'Automatic AI categorisation paused after repeated attempts. Your extracted transactions and rule-based names are intact and ready for manual review or export.'
              : temporaryServiceIssue
                ? 'AI categorisation paused briefly because the service was busy. Your extracted transactions and rule-based names are intact — try continuing in a moment.'
                : remainingRows
                  ? `AI refinement paused partway through (${remainingRows} ${remainingRows === 1 ? 'row' : 'rows'} remaining). Your extracted transactions and their rule-based names are intact.`
                  : 'AI refinement paused partway through. Your extracted transactions and their rule-based names are intact.'
            : status.state === 'done'
              ? 'AI refinement finished. Review suggested labels before exporting.'
              : 'Names and categories from your rules and saved merchants are already applied below. AI is still refining the remaining descriptions in the background, so some labels may change. You can review and export now.'}
      </p>
      {status.skipped > 0 && (
        <p
          style={{
            margin: 0,
            fontSize: 13,
            color: 'var(--color-muted)',
            background: 'var(--color-canvas)',
            borderRadius: 10,
            padding: '8px 12px',
          }}
        >
          {status.skipped} {status.skipped === 1 ? 'row needs' : 'rows need'} manual review — left untouched to keep your figures accurate.
        </p>
      )}
      {status.state === 'interrupted' && status.consented && !locked && !retriesExhausted && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 2 }}>
          <button type="button" className="capsule-btn capsule-outline" onClick={resume} disabled={pending}>
            {busy ? 'Resuming…' : isPending ? 'Updating…' : 'Continue categorising'}
          </button>
          <span className="muted" style={{ fontSize: 13 }}>
            Resumes only remaining rows without changing amounts.
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="status warn" style={{ margin: 0 }}>
          {error}
        </p>
      )}
    </section>
  );
}
