"use client";
import RowActions from '@/app/components/RowActions';
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import rulesStyles from './CARules.module.css';
import FeatureAccess from "../../../components/FeatureAccess";
import ConfirmAction from '../../../components/ConfirmAction';
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import {useSearchParams} from 'next/navigation';
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Rule={id:string;name:string;pattern:string;merchant_name:string|null;category_id:string|null;enabled:boolean;ledger_account?:string|null;voucher_type_override?:string|null};
type Category={id:string;name:string};
type Preview={label?:string;sampled?:boolean;sampleSize?:number;checked:number;matched:number;conflicts:number;sample:{id:string;date:string;source:string;merchant:string|null;conflict:boolean}[]};
export default function CARules(){const query=useSearchParams().toString();return <RuleLibrary key={query} query={query}/>;}
function RuleLibrary({query}:{query:string}){
 const suffix=query?'?'+query:'';
 const ruleApi='/api/ca/rules';
 const categoryApi='/api/ca/categories';
 const [ruleSearch,setRuleSearch]=useState('');
 const [ruleFilter,setRuleFilter]=useState<'all'|'enabled'|'disabled'>('all');
 const [restricted,setRestricted]=useState(false),[planRequired,setPlanRequired]=useState(false);
 const [items,setItems]=useState<Rule[]>([]),[cats,setCats]=useState<Category[]>([]);
 const [ledger,setLedger]=useState(''),[voucherType,setVoucherType]=useState('');
 const [editing,setEditing]=useState(''),[name,setName]=useState(''),[pattern,setPattern]=useState(''),[merchant,setMerchant]=useState(''),[category,setCategory]=useState('');
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[ready,setReady]=useState(false),[preview,setPreview]=useState<Preview|null>(null),[previewBusy,setPreviewBusy]=useState(false);
 const nameInput=useRef<HTMLInputElement>(null),previewRequest=useRef<AbortController|null>(null);
 const loadData=useCallback((signal?:AbortSignal)=>{
return Promise.all([fetch(ruleApi+suffix,{cache:'no-store',signal}),fetch(categoryApi+suffix,{cache:'no-store',signal})]).then(async ([r,c])=>{
const [data,categories]=await Promise.all([r.json().catch(()=>({})),c.json().catch(()=>({}))]);
if(signal?.aborted)return;
if(r.status===403){setRestricted(true);setPlanRequired(data.code==='plan_required');return}
if(!r.ok)throw Error(data.error||'Could not load rules.');
if(!c.ok)throw Error(categories.error||'Could not load categories.');
if(!Array.isArray(data.rules)||!Array.isArray(categories.categories))throw Error('Rule library response was incomplete. Retry.');
setReady(true);
setItems(data.rules);
setCats(categories.categories||[]);
}).catch(e=>{if(!signal?.aborted){setReady(false);setError(e instanceof Error?e.message:'Could not connect. Please retry.')}}).finally(()=>{if(!signal?.aborted)setLoading(false)});},[suffix]);
 const load=(...args:Parameters<typeof loadData>)=>{setReady(false);setLoading(true);setError('');setRestricted(false);return loadData(...args)};
 useEffect(()=>{const controller=new AbortController();void loadData(controller.signal);return()=>{controller.abort();previewRequest.current?.abort()}},[loadData]);
 function invalidate(){previewRequest.current?.abort();setPreview(null);setPreviewBusy(false)}
 function reset(){invalidate();setEditing('');setName('');setPattern('');setMerchant('');setCategory('');setLedger('');setVoucherType('')}
 function edit(rule:Rule){invalidate();setEditing(rule.id);setName(rule.name);setPattern(rule.pattern);setMerchant(rule.merchant_name||'');setCategory(rule.category_id||'');setLedger(rule.ledger_account||'');setVoucherType(rule.voucher_type_override||'');setError('');setMessage('');requestAnimationFrame(()=>{nameInput.current?.focus();nameInput.current?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})}
 const draft=()=>({...(editing?{id:editing}:{}),name,pattern,merchantName:merchant||null,categoryId:category||null,ledgerAccount:ledger||null,voucherTypeOverride:voucherType||null});
 async function save(e:FormEvent){
  e.preventDefault();if(busy||!ready)return;setBusy('save');setError('');setMessage('');
  try{
   const response=await fetch(ruleApi+suffix,{method:editing?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft()),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not save rule.');
   setItems(current=>editing?current.map(rule=>rule.id===editing?data.rule:rule):[data.rule,...current]);
   setMessage((editing?data.rule.enabled?'Rule updated. Future processing will use the new match.':'Rule updated. Enable it to use it for future processing.':'Rule created. Future matching statements will use it.')+applyCounts(data.swept,data.matched,data.conflicts));reset();
  }catch(e){setError(e instanceof Error?e.message:'Could not save rule.')}finally{setBusy('')}
 }
 async function previewDraft(){
  if(previewBusy||busy||!ready)return;const controller=new AbortController();previewRequest.current?.abort();previewRequest.current=controller;setPreviewBusy(true);setPreview(null);setError('');
  try{
   const response=await fetch(ruleApi+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...draft(),action:'preview'}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not preview rule.');if(!controller.signal.aborted)setPreview(data.preview);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not preview rule.')}finally{if(!controller.signal.aborted)setPreviewBusy(false)}
 }
 async function toggle(rule:Rule){
  if(busy||!ready)return;setBusy(rule.id);setError('');setMessage('');invalidate();
  try{
   const response=await fetch(ruleApi+suffix,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:rule.id,enabled:!rule.enabled}),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not update rule.');
   setItems(current=>current.map(item=>item.id===rule.id?data.rule:item));setMessage(rule.enabled?'Rule disabled.':'Rule enabled.');
  }catch(e){setError(e instanceof Error?e.message:'Could not update rule.')}finally{setBusy('')}
 }
function applyCounts(updated:number|null,matched:number|null,conflicts:number|null){
  const parts=[typeof updated==='number'&&updated>0?`${updated} existing unreviewed transactions updated.`:'',typeof matched==='number'?`${matched} matched in total.`:'',typeof conflicts==='number'&&conflicts>0?`${conflicts} skipped because another enabled rule also matches.`:''].filter(Boolean);
  return parts.length?' '+parts.join(' '):'';
 }
 async function apply(rule:Rule){
  if(busy||!ready||!rule.enabled)return false;setBusy(rule.id);setError('');setMessage('');
  try{
   const r=await fetch(ruleApi+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'apply',id:rule.id}),signal:AbortSignal.timeout(30000)});
   const result=await r.json();if(!r.ok)throw Error(result.error||'Could not apply rule.');
   setMessage(`${result.updated} existing unreviewed transactions updated.${applyCounts(null,result.matched,result.conflicts)} Review them before exporting.`);return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not apply rule.');return false}finally{setBusy('')}
 }
 async function remove(rule:Rule){
  if(busy||!ready)return false;setBusy(rule.id);setError('');setMessage('');
  try{
   const params=new URLSearchParams(query);params.set('id',rule.id);
   const response=await fetch(ruleApi+'?'+params,{method:'DELETE',signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not delete rule.');
   setItems(current=>current.filter(item=>item.id!==rule.id));if(editing===rule.id)reset();invalidate();setMessage('Rule deleted. Existing transactions keep their saved values.');return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not delete rule.');return false}finally{setBusy('')}
 }
 const enabledCount=items.filter(item=>item.enabled).length;
 const visibleRules=items.filter(item=>(ruleFilter==='all'||item.enabled===(ruleFilter==='enabled'))&&[item.name,item.pattern,item.merchant_name||'',cats.find(category=>category.id===item.category_id)?.name||''].some(value=>value.toLowerCase().includes(ruleSearch.trim().toLowerCase())));
 return <main className={"page ca-page "+styles.desk+" "+rulesStyles.rules}><PageHeader iconKey="rules" className={styles.header}><div><h1>Saved rules</h1><p className="muted">Reuse a name or category for a recurring description in future statements.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/books?tab=review">Open review</Link></div></PageHeader>
 {loading?<div className="workflow-loading" role="status"><span/><span/><span/><p>Loading your rule library…</p></div>:restricted?<FeatureAccess feature="Custom rules" plan="CA Solo" description="Preview and save category and merchant corrections for future client statements." planRequired={planRequired}/>:!ready?<section className="card" role="alert"><h2>Rules unavailable</h2><p className="muted">{error||'The saved rule library and category choices could not be verified.'} No rules were changed.</p><button type="button" className="btn" onClick={()=>void load()}>Retry loading rules</button></section>:<>
 {error&&<div role="alert" className="status warn">{error}{!items.length&&<button type="button" className="btn small" onClick={()=>void load()}>Retry</button>}</div>}{message&&<div role="status" className="status ok">{message}</div>}
 <section className="record-summary" aria-label="Rule library summary"><div><span>Saved rules</span><strong className="tabular-nums">{items.length}</strong></div><div><span>Enabled</span><strong className="tabular-nums">{enabledCount}</strong></div><div><span>Disabled</span><strong className="tabular-nums">{items.length-enabledCount}</strong></div></section>
 <div className={"rule-library-layout "+styles.libraryDesk}>
  <section className="card rule-editor"><div className={styles.registerHeading}><h3>Rule editor</h3><span>Future statements and selected review queue</span></div><div className="rule-editor-heading"><h2>{editing?'Edit rule':'Create a rule'}</h2><p className="muted">Use text you can verify from the source. New and edited rules apply to future processing. Apply a saved rule to unlocked, unreviewed transactions when needed.</p></div>
   <form onSubmit={save} aria-busy={busy==='save'} onChange={invalidate}>
    <fieldset disabled={Boolean(busy)} className="rule-fields">
     <section className={rulesStyles.fieldGroup} role="group" aria-labelledby="rule-match-heading"><div className={rulesStyles.groupHeading}><h3 id="rule-match-heading">Match</h3><span>Required</span></div><div className={rulesStyles.fieldGrid}>
      <label>Rule name<input ref={nameInput} required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="Monthly office rent"/></label>
      <label>Match text<input required minLength={3} maxLength={500} value={pattern} onChange={e=>setPattern(e.target.value)} placeholder="Text from the bank description"/><span className="field-hint">Literal text; capitalisation does not matter. No regular expressions.</span></label>
     </div></section>
     <section className={rulesStyles.fieldGroup} role="group" aria-labelledby="rule-correction-heading"><div className={rulesStyles.groupHeading}><h3 id="rule-correction-heading">Correction</h3><span>Optional</span></div><div className={rulesStyles.fieldGrid}>
      <label>Transaction name <span className="muted">Optional</span><input maxLength={200} value={merchant} onChange={e=>setMerchant(e.target.value)} placeholder="Confirmed name to use"/></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Keep the extracted category</option>{cats.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
     </div></section>
     <section className={rulesStyles.fieldGroup} role="group" aria-labelledby="rule-tally-heading"><div className={rulesStyles.groupHeading}><h3 id="rule-tally-heading">Tally mapping</h3><span>Optional</span></div><div className={rulesStyles.fieldGrid}>
      <label>Exact Tally ledger (optional)<input maxLength={160} value={ledger} onChange={e=>setLedger(e.target.value)}/></label>
      <label>Voucher type<select value={voucherType} onChange={e=>setVoucherType(e.target.value)}><option value="">Automatic</option><option>Payment</option><option>Receipt</option><option>Contra</option></select></label>
     </div></section>
    </fieldset>
    <p className="field-hint">Set a transaction name, category, exact Tally ledger, or voucher type. Conflicting rules remain flagged for review.</p>
    <p className={rulesStyles.prerequisite}>Enter a rule name and at least 3 match characters, then choose a correction or Tally mapping to enable preview and saving.</p>
    <div className={"rule-editor-actions "+rulesStyles.editorActions}><button type="button" className="btn" disabled={Boolean(busy)||previewBusy||!name.trim()||pattern.trim().length<3||!merchant.trim()&&!category&&!ledger.trim()&&!voucherType} onClick={()=>void previewDraft()}>{previewBusy?'Checking matches…':'Preview matches'}</button><button className="btn primary" disabled={Boolean(busy)||previewBusy||!merchant.trim()&&!category&&!ledger.trim()&&!voucherType}>{busy==='save'?'Saving…':editing?'Save changes':'Create rule'}</button>{editing&&<button type="button" className="btn quiet" disabled={Boolean(busy)} onClick={reset}>Cancel edit</button>}</div>
   </form>
   {preview&&<div className="rule-preview" role="status"><h3>{preview.label||'Sample preview (200 recent transactions)'}</h3><p><strong>{preview.matched} of {preview.checked} sampled transactions match.</strong> This is a sample, not a count of every matching transaction. Applying the rule reports the exact numbers. Nothing is changed by the preview. {preview.conflicts>0?`${preview.conflicts} matches conflict with enabled rules and will need review.`:'No conflicting rules in the matched sample.'}</p>{preview.sample.length>0&&<ol>{preview.sample.map(row=><li key={row.id}><code>{row.source}</code><span>{row.merchant||'Keep extracted name'}{row.conflict?' · Conflicting rule':''}</span></li>)}</ol>}</div>}
  </section>
  <section className="card rule-list"><div className="section-head"><div><h2>Saved rules</h2><p className="muted">{enabledCount} enabled · {items.length} total</p></div></div>{items.length>0&&<div className="rule-library-filters"><label>Find a rule<input type="search" value={ruleSearch} onChange={event=>setRuleSearch(event.target.value)} placeholder="Name, match text or category"/></label><div className="record-filterbar"><div className="record-filters" role="group" aria-label="Rule status">{(['all','enabled','disabled'] as const).map(value=><button key={value} type="button" aria-pressed={ruleFilter===value} onClick={()=>setRuleFilter(value)}>{value==='all'?'All rules':value==='enabled'?'Enabled':'Disabled'}</button>)}</div><span role="status">{visibleRules.length} of {items.length} shown</span></div></div>}{items.length===0?<div className="empty-state"><h3>Your first reusable correction.</h3><p className="muted">Create a rule for a recurring description you recognise. Preview its matches before saving.</p></div>:visibleRules.length===0?<div className="empty-state"><h3>No rules match these filters</h3><button type="button" className="btn small" onClick={()=>{setRuleSearch('');setRuleFilter('all')}}>Clear filters</button></div>:<ul className="saved-rule-list">{visibleRules.map(rule=><li key={rule.id}><article className={rulesStyles.savedRecord}><div className="saved-rule-title"><strong>{rule.name}</strong><span className={`status ${rule.enabled?'ok':''}`}>{rule.enabled?'Enabled':'Disabled'}</span></div><dl className={rulesStyles.ruleFacts}><div><dt>Match</dt><dd><code>{rule.pattern}</code></dd></div><div><dt>Correction</dt><dd>{rule.merchant_name||'Keep extracted name'}<span aria-hidden="true"> · </span>{cats.find(item=>item.id===rule.category_id)?.name||'Keep extracted category'}</dd></div><div><dt>Tally mapping</dt><dd><span>Ledger: {rule.ledger_account||'No exact ledger'}</span><span>Voucher: {rule.voucher_type_override||'Automatic'}</span></dd></div></dl><div className={"row-actions "+rulesStyles.savedActions}><button type="button" className="btn small" disabled={Boolean(busy)} onClick={()=>edit(rule)}>Edit</button><RowActions>{rule.enabled&&<ConfirmAction label="Apply to unreviewed" title="Apply the saved rule?" description="Update matching unlocked rows in the selected client, or across this practice if no client is selected. Manual corrections are retained; rows still require review." confirmLabel="Apply rule" busy={busy===rule.id} disabled={Boolean(busy&&busy!==rule.id)} error={error} onConfirm={()=>apply(rule)}/>}<button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={()=>void toggle(rule)}>{busy===rule.id?'Saving…':rule.enabled?'Disable':'Enable'}</button><ConfirmAction label="Delete" title="Delete this rule?" description="Future processing will stop using this rule. Existing transactions and their source evidence keep their saved values." confirmLabel="Delete rule" busy={busy===rule.id} disabled={Boolean(busy&&busy!==rule.id)} error={error} onConfirm={()=>remove(rule)}/></RowActions></div></article></li>)}</ul>}</section>
 </div></>}
 </main>;
}
