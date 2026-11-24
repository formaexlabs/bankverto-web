'use client';
import {useState} from 'react';
import {Theme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {Button} from '@astryxdesign/core/Button';

const entries=[{name:'Office supplies',direction:'Debit',amount:'₹1,250.00'},{name:'Client payment',direction:'Credit',amount:'₹8,000.00'}];

export default function Pilot(){
 const [selected,setSelected]=useState(0);
 const [reviewed,setReviewed]=useState([]);
 const entry=entries[selected];
 return <main className="pilot">
  <p className="kicker">BANKVERTO / COMPONENT LAB</p>
  <h1>Review a financial record.</h1>
  <p>Local synthetic fixture. No customer information, network requests or persisted changes.</p>
  <Theme theme={neutralTheme}>
   <section className="panel" aria-labelledby="record-heading">
    <h2 id="record-heading">Statement review</h2>
    <div role="group" aria-label="Sample records" className="records">{entries.map((item,i)=><Button key={item.name} label={item.name} variant={i===selected?'secondary':'ghost'} onClick={()=>setSelected(i)} aria-pressed={i===selected}/>)}</div>
    <dl><div><dt>Description</dt><dd>{entry.name}</dd></div><div><dt>Direction</dt><dd>{entry.direction}</dd></div><div><dt>Amount</dt><dd className="money">{entry.amount}</dd></div></dl>
    <div className="actions"><Button label="Mark sample reviewed" variant="primary" isDisabled={reviewed.includes(selected)} onClick={()=>setReviewed(prev=>prev.includes(selected)?prev:[...prev,selected])}/><Button label="Reset sample" variant="secondary" onClick={()=>{setReviewed([]);setSelected(0);}}/></div>
    <p role="status" aria-live="polite">{reviewed.length} of {entries.length} sample records reviewed.</p>
   </section>
  </Theme>
 </main>;
}
