"use client";
import PageHeader from '@/app/components/PageHeader';
import FeatureAccess from "../../components/FeatureAccess";
import AppNav from '../../components/AppNav';
import ConfirmAction from '../../components/ConfirmAction';
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import {useSearchParams} from 'next/navigation';
import Link from "../CAWorkspaceLink";
import NextLink from 'next/link';
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Rule={id:string;name:string;pattern:string;merchant_name:string|null;category_id:string|null;enabled:boolean};
type Category={id:string;name:string};
type Preview={checked:number;matched:number;conflicts:number;sample:{id:string;date:string;source:string;merchant:string|null;conflict:boolean}[]};
export default function CARules(){const query=useSearchParams().toString();return <RuleLibrary key={query} query={query} personal={false}/>;}
export function PersonalRules(){return <RuleLibrary key="personal" query="" personal={true}/>;}
function RuleLibrary({query,personal}:{query:string;personal:boolean}){
 const suffix=query&&!personal?'?'+query:'';
 const ruleApi=personal?'/api/personal/rules':'/api/ca/rules';
 const categoryApi=personal?'/api/categories':'/api/ca/categories';
 const [restricted,setRestricted]=useState(false),[planRequired,setPlanRequired]=useState(false);
 const [items,setItems]=useState<Rule[]>([]),[cats,setCats]=useState<Category[]>([]);
 const [editing,setEditing]=useState(''),[name,setName]=useState(''),[pattern,setPattern]=useState(''),[merchant,setMerchant]=useState(''),[category,setCategory]=useState('');
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[previewBusy,setPreviewBusy]=useState(false);
 const nameInput=useRef<HTMLInputElement>(null),previewRequest=useRef<AbortController|null>(null);
 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);setError('');setRestricted(false);
  try{
   const [r,c]=await Promise.all([fetch(ruleApi+suffix,{cache:'no-store',signal}),fetch(categoryApi+suffix,{cache:'no-store',signal})]);
   const [data,categories]=await Promise.all([r.json().catch(()=>({})),c.json().catch(()=>({}))]);
   if(signal?.aborted)return;
   if(r.status===403){setRestricted(true);setPlanRequired(data.code==='plan_required');return}
   if(!r.ok)throw Error(data.error||'Could not load rules.');if(!c.ok)throw Error(categories.error||'Could not load categories.');
   setItems(data.rules||[]);setCats(categories.categories||[]);
  }catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:'Could not connect. Please retry.')}
  finally{if(!signal?.aborted)setLoading(false)}
 },[suffix]);
 useEffect(()=>{const controller=new AbortController();void load(controller.signal);return()=>{controller.abort();previewRequest.current?.abort()}},[load]);
 function invalidate(){previewRequest.current?.abort();setPreview(null);setPreviewBusy(false)}
 function reset(){invalidate();setEditing('');setName('');setPattern('');setMerchant('');setCategory('')}
 function edit(rule:Rule){invalidate();setEditing(rule.id);setName(rule.name);setPattern(rule.pattern);setMerchant(rule.merchant_name||'');setCategory(rule.category_id||'');setError('');setMessage('');requestAnimationFrame(()=>{nameInput.current?.focus();nameInput.current?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})}
 const draft=()=>({...(editing?{id:editing}:{}),name,pattern,merchantName:merchant||null,categoryId:category||null});
 async function save(e:FormEvent){
  e.preventDefault();if(busy)return;setBusy('save');setError('');setMessage('');
  try{
   const response=await fetch(ruleApi+suffix,{method:editing?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft()),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not save rule.');
   setItems(current=>editing?current.map(rule=>rule.id===editing?data.rule:rule):[data.rule,...current]);
   setMessage(editing?data.rule.enabled?'Rule updated. Future processing will use the new match.':'Rule updated. Enable it to use it for future processing.':'Rule created. Future matching statements will use it.');reset();
  }catch(e){setError(e instanceof Error?e.message:'Could not save rule.')}finally{setBusy('')}
 }
 async function previewDraft(){
  if(previewBusy||busy)return;const controller=new AbortController();previewRequest.current?.abort();previewRequest.current=controller;setPreviewBusy(true);setPreview(null);setError('');
  try{
   const response=await fetch(ruleApi+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...draft(),action:'preview'}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not preview rule.');if(!controller.signal.aborted)setPreview(data.preview);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not preview rule.')}finally{if(!controller.signal.aborted)setPreviewBusy(false)}
 }
 async function toggle(rule:Rule){
  if(busy)return;setBusy(rule.id);setError('');setMessage('');invalidate();
  try{
   const response=await fetch(ruleApi+suffix,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:rule.id,enabled:!rule.enabled}),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not update rule.');
   setItems(current=>current.map(item=>item.id===rule.id?data.rule:item));setMessage(rule.enabled?'Rule disabled.':'Rule enabled.');
  }catch(e){setError(e instanceof Error?e.message:'Could not update rule.')}finally{setBusy('')}
 }
 async function remove(rule:Rule){
  if(busy)return false;setBusy(rule.id);setError('');setMessage('');
  try{
   const params=new URLSearchParams(query);params.set('id',rule.id);
   const response=await fetch(ruleApi+'?'+params,{method:'DELETE',signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not delete rule.');
   setItems(current=>current.filter(item=>item.id!==rule.id));if(editing===rule.id)reset();invalidate();setMessage('Rule deleted. Existing transactions keep their saved values.');return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not delete rule.');return false}finally{setBusy('')}
 }
 return <main className={personal?'page personal-page':'page ca-page'}><AppNav/><PageHeader><div><h1>{personal?'Personal rules':'Rule library'}</h1><p className="muted">A confirmed correction, ready for the next statement. Rules match literal text without changing dates, amounts or balances.</p></div><div className="section-actions">{personal?<NextLink className="btn" href="/transactions">Open transactions</NextLink>:<><CAWorkspaceSwitcher/><Link className="btn" href="/ca/review">Open review</Link></>}</div></PageHeader>
 {loading?<div className="workflow-loading" role="status"><span/><span/><span/><p>Loading your rule library…</p></div>:restricted?(personal?<section className="card"><h2>Personal Pro rules</h2><p className="muted">{planRequired?'Advanced rules will be available when Personal Pro subscriptions are activated. Your existing transactions remain unchanged.':'This workspace does not have access to Personal rules.'}</p><NextLink className="btn" href="/billing/upgrade">View Personal plans</NextLink></section>:<FeatureAccess feature="Custom rules" plan="CA Solo" description="Preview and save category and merchant corrections for future client statements." planRequired={planRequired}/>):<>
 {error&&<div role="alert" className="status warn">{error}{!items.length&&<button type="button" className="btn small" onClick={()=>void load()}>Retry</button>}</div>}{message&&<div role="status" className="status ok">{message}</div>}
 <div className="rule-library-layout">
  <section className="card rule-editor"><div className="rule-editor-heading"><span className="eyebrow">{editing?'Edit rule':'New rule'}</span><h2>{editing?'Edit rule':'Create a rule'}</h2><p className="muted">Use text you can verify from the source. New and edited rules apply to future processing.</p></div>
   <form onSubmit={save} aria-busy={busy==='save'} onChange={invalidate}>
    <fieldset disabled={Boolean(busy)} className="rule-fields">
     <label>Rule name<input ref={nameInput} required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="Monthly office rent"/></label>
     <label>Match text<input required minLength={3} maxLength={500} value={pattern} onChange={e=>setPattern(e.target.value)} placeholder="Text from the bank description"/><span className="field-hint">Literal text; capitalisation does not matter. No regular expressions.</span></label>
     <label>Transaction name <span className="muted">Optional</span><input maxLength={200} value={merchant} onChange={e=>setMerchant(e.target.value)} placeholder="Confirmed name to use"/></label>
     <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Keep the extracted category</option>{cats.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </fieldset>
    <p className="field-hint">Set a transaction name, a category, or both. Conflicting rules remain flagged for review.</p>
    <div className="rule-editor-actions"><button type="button" className="btn" disabled={Boolean(busy)||previewBusy||!name.trim()||pattern.trim().length<3||!merchant.trim()&&!category} onClick={()=>void previewDraft()}>{previewBusy?'Checking matches…':'Preview matches'}</button><button className="btn primary" disabled={Boolean(busy)||previewBusy||!merchant.trim()&&!category}>{busy==='save'?'Saving…':editing?'Save changes':'Create rule'}</button>{editing&&<button type="button" className="btn quiet" disabled={Boolean(busy)} onClick={reset}>Cancel edit</button>}</div>
   </form>
   {preview&&<div className="rule-preview" role="status"><h3>{preview.matched} matches in {preview.checked} recent transactions</h3><p>This sample checks up to 200 recent transactions in this workspace. It does not change records. {preview.conflicts>0?`${preview.conflicts} matches conflict with enabled rules and will need review.`:'No conflicting rules in the matched sample.'}</p>{preview.sample.length>0&&<ol>{preview.sample.map(row=><li key={row.id}><code>{row.source}</code><span>{row.merchant||'Keep extracted name'}{row.conflict?' · Conflicting rule':''}</span></li>)}</ol>}</div>}
  </section>
  <section className="card rule-list"><div className="section-head"><div><h2>Saved rules</h2><p className="muted">{items.filter(item=>item.enabled).length} enabled · {items.length} total</p></div></div>{items.length===0?<div className="empty-state"><span className="empty-state-index" aria-hidden="true">01</span><h3>Your first reusable correction.</h3><p className="muted">Create a rule for a recurring description you recognise. Preview its matches before saving.</p></div>:<ul className="saved-rule-list">{items.map(rule=><li key={rule.id}><div className="saved-rule-title"><strong>{rule.name}</strong><span className={`status ${rule.enabled?'ok':''}`}>{rule.enabled?'Enabled':'Disabled'}</span></div><code>{rule.pattern}</code><p>{rule.merchant_name||'Keep extracted name'} · {cats.find(item=>item.id===rule.category_id)?.name||'Keep extracted category'}</p><div className="row-actions"><button type="button" className="btn small" disabled={Boolean(busy)} onClick={()=>edit(rule)}>Edit</button><button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={()=>void toggle(rule)}>{busy===rule.id?'Saving…':rule.enabled?'Disable':'Enable'}</button><ConfirmAction label="Delete" title="Delete this rule?" description="Future processing will stop using this rule. Existing transactions and their source evidence keep their saved values." confirmLabel="Delete rule" busy={busy===rule.id} disabled={Boolean(busy&&busy!==rule.id)} error={error} onConfirm={()=>remove(rule)}/></div></li>)}</ul>}</section>
 </div></>}
 </main>;
}
