"use client";

import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
import {formatDecimal} from "@/lib/decimal-format";
import {directionLabel,railLabel,typeLabel} from "@/lib/transaction-identity";

type TransactionEvidence={
  transaction_date:string;
  merchant_name:string|null;
  description:string|null;
  transaction_label:string|null;
  transaction_type:string|null;
  payment_rail:string|null;
  direction:string;
  amount:string;
  currency:string;
};

type Item={
  id:string;
  transaction_id:string;
  status:string;
  note:string|null;
  transactions?:TransactionEvidence|null;
};

const RECON_PAGE_SIZE=100;

export default function CAReconciliation(){
  const [items,setItems]=useState<Item[]>([]);
  const [filter,setFilter]=useState<"open"|"matched"|"ignored">("open");
  const [page,setPage]=useState(1);
  const [total,setTotal]=useState<number|null>(null);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(true);
  const [queueReady,setQueueReady]=useState(false);
  const [updating,setUpdating]=useState("");
  const [selectedId,setSelectedId]=useState("");

  const request=useRef<AbortController|null>(null);
 const scope=filter+":"+page;
 const [renderedScope,setRenderedScope]=useState(scope);
 if(renderedScope!==scope){setRenderedScope(scope);setLoading(true);setQueueReady(false);setTotal(null);setError('');setItems([]);setSelectedId("");}
 const loadData=useCallback(()=>{
 request.current?.abort();const controller=new AbortController();request.current=controller;
setQueueReady(false);
const params=new URLSearchParams(window.location.search);
params.set("status",filter);
params.set("page",String(page));
return fetch("/api/ca/reconciliation?"+params.toString(),{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])}).then(async (response)=>{
const body:unknown=await response.json().catch(()=>({}));
if(controller.signal.aborted)return;
const data=(body&&typeof body==="object"?body:{}) as {items?:Item[];error?:string;total?:number;page?:number;pageSize?:number};
if(!response.ok)throw new Error(data.error||"Could not load reconciliation queue.");
if(!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||data.total===undefined||data.total<0||data.page!==page||data.pageSize!==RECON_PAGE_SIZE||data.items.length!==Math.min(RECON_PAGE_SIZE,Math.max(0,data.total-(page-1)*RECON_PAGE_SIZE)))throw new Error("Could not verify the complete reconciliation page.");
const next=data.items;
setItems(next);
setTotal(data.total);
setSelectedId(previous=>next.some(item=>item.id===previous)?previous:(next[0]?.id||""));
setQueueReady(true);
}).catch(e=>{
      if(!controller.signal.aborted){setQueueReady(false);setItems([]);setTotal(null);setSelectedId("");setError(e instanceof Error?e.message:"Could not connect. Please retry.");}
    }).finally(()=>{
      if(!controller.signal.aborted)setLoading(false);
    });},[filter,page]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");return loadData(...args)};

  useEffect(()=>{void loadData();return()=>request.current?.abort()},[loadData]);

  async function resolve(id:string,status:"open"|"matched"|"ignored"){
    if(updating||loading||!queueReady)return;
    setUpdating(id);setError("");setMessage("");
    try{
      const response=await fetch("/api/ca/reconciliation"+window.location.search,{
        method:"PATCH",
        signal:AbortSignal.timeout(15000),
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,status}),
      });
      const body:unknown=await response.json().catch(()=>({}));
      const data=(body&&typeof body==="object"?body:{}) as {error?:string};
      if(!response.ok)throw new Error(data.error||"Could not update item.");
      setMessage(status==="open"?"Reconciliation item reopened. Its earlier review history is preserved.":status==="matched"?"Manual reconciliation status saved. No invoice or external payment evidence was verified.":"Reconciliation item ignored with its audit trail preserved.");
      await load();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not update item.");
    }finally{
      setUpdating("");
    }
  }

  const maxPage=total===null?1:Math.max(1,Math.ceil(total/RECON_PAGE_SIZE));
  const selected=items.find(item=>item.id===selectedId)||items[0]||null;
  const transaction=selected?.transactions||null;

  return <main className={"page ca-reconciliation-page "+styles.desk}>
    
    <PageHeader iconKey="reconciliation" className={styles.header}>
      <div>

        <h1>Statement checks</h1>
        <p className="muted">Check flagged transactions and record your decision. Invoice matches are handled separately.</p>
      </div>
      <div className="section-actions">
        <CAWorkspaceSwitcher/>
        <Link className="btn" href="/ca/books?tab=review">Review queue</Link>
        <Link className="btn" href="/ca/tally?tab=mapping">Ledger mapping</Link>
        <Link className="btn" href="/ca/books?tab=invoices">Invoice matching</Link>
      </div>
    </PageHeader>

    {error&&<div role="alert" className="status warn">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}
    {message&&<div role="status" className="status ok">{message}</div>}

    <div className={styles.reconToolbar}><div><strong>Statement exceptions</strong><small>Manual decisions · source evidence retained</small></div><div className="recon-filter-tabs" role="group" aria-label="Reconciliation status">
      {(["open","matched","ignored"] as const).map(value=><button key={value} type="button" disabled={Boolean(updating)} aria-pressed={filter===value} className={filter===value?"active":""} onClick={()=>{setPage(1);setFilter(value)}}>{value==="open"?"Open":value==="matched"?"Matched manually":"Ignored"}</button>)}
    </div></div>

    <section className={"recon-workspace "+styles.reconDesk} aria-busy={loading}>
      <aside className="recon-list">
        <div className="recon-list-head"><span>QUEUE · {filter}</span><b>{loading?"…":queueReady?total??"—":"—"}</b></div>
        {loading?<div className="recon-loading" role="status" aria-label="Loading reconciliation items"><i/><i/><i/></div>:!queueReady?<div className="empty-state" role="status"><h2>Queue unavailable</h2><p className="muted">The queue could not be verified. An unavailable list does not mean all exceptions are resolved.</p></div>:items.length===0?
          <div className="empty-state"><h2>{page>1?"No items on this page":`No ${filter} items`}</h2><p className="muted">{page>1?"Try the previous page.":filter==="open"?"No unresolved reconciliation exceptions remain.":"No items have this status."}</p>{page>1&&<button type="button" className="btn small" onClick={()=>setPage(p=>Math.max(1,p-1))}>Previous page</button>}</div>
          :<>{items.map(item=>{
            const tx=item.transactions;
            return <button type="button" key={item.id} className={selected?.id===item.id?"active":""} aria-pressed={selected?.id===item.id} disabled={Boolean(updating)} onClick={()=>setSelectedId(item.id)}>
              <span><strong>{tx?.merchant_name||tx?.description||"Unidentified counterparty"}</strong><small>{tx?.transaction_date||"—"} · {railLabel(tx?.payment_rail)}</small></span>
              <b>{tx?.amount==null?"Amount unavailable":`${tx.direction==="debit"?"−":tx.direction==="credit"?"+":""}${tx.currency||"XXX"} ${formatDecimal(tx.amount)}`}</b>
            </button>;
          })}
          {total!==null&&total>0&&<nav className="recon-pagination" aria-label="Reconciliation pages">
            <span className="muted">Page {page} of {maxPage} · {items.length} shown</span>
            <div className="row-actions"><button type="button" className="btn small" disabled={Boolean(updating)||page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>Previous</button><button type="button" className="btn small" disabled={Boolean(updating)||page>=maxPage} onClick={()=>setPage(p=>Math.min(maxPage,p+1))}>Next</button></div>
          </nav>}</>}
      </aside>

      <article className="recon-detail">
        {loading?<p role="status" className="muted">Loading reconciliation evidence…</p>:!queueReady?<p role="status" className="muted">Reconciliation evidence could not be verified. Retry loading before taking action.</p>:selected&&transaction?<><div className="recon-detail-head">
          <div><h2>{transaction.merchant_name||transaction.description||"Unidentified counterparty"}</h2><p>{transaction.transaction_label||directionLabel(transaction.direction)} · {typeLabel(transaction.transaction_type)}</p></div>
          <span className={`status ${selected.status==="matched"?"ok":selected.status==="open"?"warn":""}`}>{selected.status}</span>
        </div>
        <div className="recon-compare">
          <section><span>BANK EVIDENCE</span><dl><div><dt>Date</dt><dd>{transaction.transaction_date}</dd></div><div><dt>Direction</dt><dd>{directionLabel(transaction.direction)}</dd></div><div><dt>Rail</dt><dd>{railLabel(transaction.payment_rail)}</dd></div><div><dt>Amount</dt><dd>{transaction.direction==="debit"?"−":"+"}{transaction.currency} {formatDecimal(transaction.amount)}</dd></div></dl></section>
          <section><span>RECONCILIATION STATE</span><dl><div><dt>Status</dt><dd>{selected.status}</dd></div><div><dt>Note</dt><dd>{selected.note||"No reviewer note"}</dd></div><div><dt>Evidence policy</dt><dd>A manual decision, not a verified invoice match. Source row preserved; no invoice or external payment evidence was verified.</dd></div></dl></section>
        </div>
        {selected.status==="open"?<div className="recon-actions"><button type="button" className="btn primary" disabled={updating===selected.id} onClick={()=>void resolve(selected.id,"matched")}>{updating===selected.id?"Saving…":"Mark matched manually"}</button><button type="button" className="btn" disabled={updating===selected.id} onClick={()=>void resolve(selected.id,"ignored")}>{updating===selected.id?"Saving…":"Ignore exception"}</button></div>:<div className="recon-actions"><p className="muted">This item is resolved. Reopen it if the manual decision needs another review.</p><button type="button" className="btn" disabled={updating===selected.id} onClick={()=>void resolve(selected.id,"open")}>{updating===selected.id?"Reopening…":"Reopen for review"}</button></div>}
        </>:<div className="empty-state"><h2>Select an item</h2><p className="muted">Choose a reconciliation exception to inspect its evidence.</p></div>}
      </article>
    </section>
  </main>;
}
