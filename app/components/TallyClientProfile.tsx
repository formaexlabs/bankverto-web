'use client';
import {useEffect,useState} from 'react';
import {filterBankLedgers,readTallyLedgerFile,type TallyLedger} from '@/lib/tally-ledgers';

export default function TallyClientProfile({workspaceId,clientId}:{workspaceId:string;clientId:string}){
 const [company,setCompany]=useState(''),[bank,setBank]=useState(''),[suspense,setSuspense]=useState('Suspense A/c'),[ledgers,setLedgers]=useState<TallyLedger[]>([]);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const suffix='?'+new URLSearchParams({workspaceId,clientId});
 useEffect(()=>{const c=new AbortController();fetch('/api/ca/tally-profile'+suffix,{cache:'no-store',signal:AbortSignal.any([c.signal,AbortSignal.timeout(15000)])}).then(async r=>{
  const b=await r.json();if(!r.ok)throw Error(b.error||'Could not load Tally settings.');
  if(c.signal.aborted)return;if(b.profile){setCompany(b.profile.company);setBank(b.profile.bank_ledger);setSuspense(b.profile.suspense_ledger);setLedgers(b.profile.ledgers||[]);}setReady(true);
 }).catch(e=>{if(!c.signal.aborted)setError(e.message)});return()=>c.abort()},[suffix]);
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');setMessage('');try{
  const r=await fetch('/api/ca/tally-profile'+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company,bankLedger:bank,suspenseLedger:suspense,ledgers}),signal:AbortSignal.timeout(20000)});const b=await r.json();if(!r.ok)throw Error(b.error||'Could not save settings.');setMessage('Client Tally settings saved.');window.dispatchEvent(new Event('bankverto-tally-profile-saved'));
 }catch(e){setError(e instanceof Error?e.message:'Could not save settings.')}finally{setBusy(false)}}
 return <section className="card"><h2>Client Tally company and Chart of Accounts</h2><p className="muted">Import the exact ledger list exported from this client’s Tally company. Bankverto does not automatically import or guess ledger masters. You can prepare a separate master XML in Tally export after explicitly choosing parent groups.</p>{ready&&<form onSubmit={save}>
  <label>Chart of Accounts (.xml or .xlsx)<input type="file" accept=".xml,.xlsx" disabled={busy} onChange={async event=>{const file=event.target.files?.[0];if(!file)return;setBusy(true);setError('');setMessage('');try{const entries=await readTallyLedgerFile(file);setLedgers(entries);setMessage(entries.length+' ledger names loaded. Select the bank and suspense ledgers, then save.')}catch(e){setError(e instanceof Error?e.message:'Import failed.')}finally{setBusy(false);event.target.value=''}}}/></label>
  <p>{ledgers.length} exact ledger names</p>
  <label>Company name (optional)<input maxLength={160} value={company} onChange={e=>setCompany(e.target.value)} placeholder='e.g. Sharma Logistics Pvt Ltd'/></label>
  <label>Bank ledger<input required maxLength={160} list="client-tally-bank-ledgers" value={bank} onChange={e=>setBank(e.target.value)} placeholder='e.g. HDFC Bank - 0423'/></label>
  <label>Suspense ledger<input required maxLength={160} list="client-tally-ledgers" value={suspense} onChange={e=>setSuspense(e.target.value)}/></label>
  <datalist id="client-tally-bank-ledgers">{filterBankLedgers(ledgers).map(l=><option value={l.name} key={l.name}>{l.group}</option>)}</datalist>
  <datalist id="client-tally-ledgers">{ledgers.map(l=><option value={l.name} key={l.name}>{l.group}</option>)}</datalist>
  <button className="btn primary" disabled={busy}>{busy?'Working…':'Save client Tally settings'}</button>
 </form>}{!ready&&!error&&<p role="status">Loading settings…</p>}{error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status">{message}</p>}</section>;
}
