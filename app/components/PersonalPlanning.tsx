'use client';
import TableFrame from "@/app/components/TableFrame";
import {indiaCalendarDate} from '@/lib/india';
import {useEffect,useState} from 'react';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import {debtProjection} from '@/lib/debt-planning';
import ConfirmAction from './ConfirmAction';
import RowActions from './RowActions';

type RecordItem={id:string;kind:string;name:string;currency:string;current_amount:string;target_amount:string|null;target_date:string|null;as_of:string;annual_rate:string|null;monthly_payment:string|null};
const today=()=>indiaCalendarDate();
export default function PersonalPlanning({mode}:{mode:'goals'|'networth'}){
  const [open,setOpen]=useState(false),[records,setRecords]=useState<RecordItem[]>([]),[totals,setTotals]=useState<{currency:string;total:string}[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[refresh,setRefresh]=useState(0);
  const [id,setId]=useState(''),[kind,setKind]=useState(mode==='goals'?'goal':'asset'),[name,setName]=useState(''),[currency,setCurrency]=useState('INR'),[current,setCurrent]=useState(''),[target,setTarget]=useState(''),[date,setDate]=useState(''),[asOf,setAsOf]=useState(today()),[rate,setRate]=useState(''),[payment,setPayment]=useState('');
  const requestKey=JSON.stringify([open,refresh]);
  const [renderedRequest,setRenderedRequest]=useState(requestKey);
  if(renderedRequest!==requestKey){setRenderedRequest(requestKey);setBusy(open);setError('');}
  useEffect(()=>{if(!open)return;const controller=new AbortController();fetch('/api/planning',{signal:controller.signal,cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error);setRecords(b.records||[]);setTotals(b.netWorth||[])}).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});return()=>controller.abort()},[open,refresh]);
  function reset(){setId('');setKind(mode==='goals'?'goal':'asset');setName('');setCurrency('INR');setCurrent('');setTarget('');setDate('');setAsOf(today());setRate('');setPayment('');}
  async function save(){setBusy(true);setError('');setMessage('');try{const r=await fetch('/api/planning',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id||undefined,kind,name,currency,currentAmount:current,targetAmount:kind==='goal'?target:'',targetDate:kind==='goal'?date:'',asOf,annualRate:rate,monthlyPayment:payment})});const b=await r.json();if(!r.ok)throw Error(b.error);reset();setMessage('Planning record saved.');setRefresh(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}}
  async function remove(recordId:string){setBusy(true);setError('');try{const r=await fetch('/api/planning?id='+recordId,{method:'DELETE',signal:AbortSignal.timeout(30000)});const b=await r.json();if(!r.ok)throw Error(b.error);if(id===recordId)reset();setRefresh(n=>n+1);return true;}catch(e){setError(e instanceof Error?e.message:'Could not delete.');return false;}finally{setBusy(false);}}
  function edit(r:RecordItem){setId(r.id);setKind(r.kind);setName(r.name);setCurrency(r.currency);setCurrent(r.current_amount);setTarget(r.target_amount||'');setDate(r.target_date||'');setAsOf(r.as_of);setRate(r.annual_rate||'');setPayment(r.monthly_payment||'');}
  const relevant=records.filter(r=>mode==='goals'?r.kind==='goal':r.kind!=='goal');
  return <details className='personal-planning' open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>{mode==='goals'?'Savings goals and annual expenses':'Net worth and debt planning'}</summary>
    {open&&<>
      <p className='muted'>{mode==='goals'?'Track money set aside for a goal or an annual bill. Enter saved amounts yourself; no bank money is moved.':'Enter asset and liability balances as dated snapshots. Totals include only these records, separated by currency. Savings goals are excluded to avoid counting the same money twice.'}</p>
      {error&&<p role='alert' className='status warn'>{error} <button type='button' className='btn small' disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>}{message&&<p role='status'>{message}</p>}
      {mode==='networth'&&totals.length>0&&<dl className='report-facts'>{totals.map(t=><div key={t.currency}><dt>{t.currency} net worth</dt><dd>{formatCurrencyDecimal(t.total,t.currency)}</dd></div>)}</dl>}
      <form className='workflow-form planning-form' onSubmit={e=>{e.preventDefault();void save()}}>
        {mode==='networth'&&<label>Type<select value={kind} disabled={busy||!!id} onChange={e=>setKind(e.target.value)}><option value='asset'>Asset</option><option value='liability'>Liability or loan</option></select></label>}
        <label>Name<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} disabled={busy} placeholder={mode==='goals'?'Emergency fund or insurance renewal':'Savings account, property or loan'}/></label>
        <label>Currency<input required maxLength={3} pattern='[A-Za-z]{3}' disabled={busy||!!id} value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase())}/></label>
        <label>{mode==='goals'?'Saved amount':kind==='liability'?'Outstanding balance':'Current value'}<input required inputMode='decimal' pattern='\d+(\.\d{1,2})?' value={current} onChange={e=>setCurrent(e.target.value)} disabled={busy}/></label>
        <label>Balance as of<input required type='date' max={today()} value={asOf} onChange={e=>setAsOf(e.target.value)} disabled={busy}/></label>
        {mode==='goals'&&<><label>Goal amount<input required inputMode='decimal' pattern='\d+(\.\d{1,2})?' value={target} onChange={e=>setTarget(e.target.value)} disabled={busy}/></label><label>Target date (optional)<input type='date' value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></label></>}
        {kind==='liability'&&<><label>Annual interest rate % (optional)<input inputMode='decimal' value={rate} onChange={e=>setRate(e.target.value)} disabled={busy}/></label><label>Monthly payment (optional)<input inputMode='decimal' value={payment} onChange={e=>setPayment(e.target.value)} disabled={busy}/></label></>}
        <button className='btn primary' disabled={busy}>{busy?'Saving or loading…':id?'Save changes':mode==='goals'?'Add goal':'Add balance'}</button>{id&&<button type='button' className='btn quiet' disabled={busy} onClick={reset}>Cancel edit</button>}
      </form>
      {!busy&&!relevant.length&&<p>No {mode==='goals'?'goals':'balances'} entered yet.</p>}
      {relevant.length>0&&<TableFrame label="Planning records" className='table-wrap'><table className='mobile-card-table'><thead><tr><th scope="col">{mode==='goals'?'Goal':'Asset or liability'}</th><th scope="col" className="numeric">Balance</th><th scope="col">{mode==='goals'?'Target':'Details'}</th><th scope="col">As of</th><th scope="col">Actions</th></tr></thead><tbody>{relevant.map(r=>{
        let estimate:ReturnType<typeof debtProjection>|null=null;
        if(r.kind==='liability'&&r.annual_rate&&r.monthly_payment){try{estimate=debtProjection(r.current_amount,r.annual_rate,r.monthly_payment)}catch{}}
        return <tr key={r.id}><td data-label='Name'>{r.name}<div className='muted'>{r.kind}</div></td><td data-label='Balance'>{formatCurrencyDecimal(r.current_amount,r.currency)}</td><td data-label='Details'>{r.kind==='goal'?<>{formatCurrencyDecimal(r.target_amount||'0',r.currency)}{r.target_date&&<div>By {r.target_date}</div>}</>:estimate?<>{estimate.reason||`${estimate.months} monthly payments remaining`} {estimate.interest&&<div>Estimated interest: {formatCurrencyDecimal(estimate.interest,r.currency)}</div>}</>:'Manual balance'}</td><td data-label='As of'>{r.as_of}</td><td data-label='Actions'><button type='button' className='btn small' disabled={busy} onClick={()=>edit(r)}>Edit</button> <RowActions><ConfirmAction label='Delete' title={'Delete '+r.name+'?'} description='Remove this planning record. Bank transactions remain available.' confirmLabel='Delete record' busy={busy} error={error} onConfirm={()=>remove(r.id)}/></RowActions></td></tr>;
      })}</tbody></table></TableFrame>}
      {mode==='networth'&&<p className='field-hint'>Debt estimates assume the entered annual rate, monthly interest and fixed payments. Fees, changing rates and lender-specific schedules are excluded.</p>}
    </>}
  </details>;
}
