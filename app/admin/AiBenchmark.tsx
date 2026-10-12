'use client';
import {useState} from 'react';

type Accuracy={rows:number;type_matches:number;category_matches:number;name_matches:number;subscription_matches:number;review_flags:number};
type Result={model:string;mode:Choice;fixture:'synthetic';fixture_version:string;benchmark_rows:number;schema_valid:boolean;accuracy:Accuracy|null;latency_ms:number|null;input_tokens:number|null;output_tokens:number|null;reasoning_tokens:number|null;estimated_neurons:number|null};
type Choice='qwen'|'qwen_tuned'|'baseline';
const options:{id:Choice;label:string}[]=[{id:'qwen',label:'Qwen3 — original'},{id:'qwen_tuned',label:'Qwen3 — tuned (production)'},{id:'baseline',label:'GPT-OSS 20B — previous model'}];
const pct=(n:number,total:number)=>total?Math.round(n/total*100)+'%':'—';

export default function AiBenchmark(){
 const [results,setResults]=useState<Partial<Record<Choice,Result>>>({});
 const [busy,setBusy]=useState<Choice|null>(null);
 const [error,setError]=useState('');
 async function run(model:Choice){
  if(busy)return;
  setBusy(model);setError('');
  try{
   const response=await fetch('/api/admin/ai-benchmark',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model}),cache:'no-store'});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||'Benchmark failed.');
   if(data.fixture!=='synthetic'||data.benchmark_rows!==8)throw Error('Benchmark returned invalid data.');
   setResults(previous=>({...previous,[model]:data as Result}));
  }catch(e){setError(e instanceof Error?e.message:'Benchmark could not run.')}finally{setBusy(null)}
 }
 const q=results.qwen_tuned,b=results.baseline;
 return <section className="card" style={{marginTop:18}} aria-labelledby="ai-model-benchmark">
  <div className="section-head"><div><span className="eyebrow">AI verification</span><h2 id="ai-model-benchmark">Synthetic model comparison</h2><p className="muted">Compare the exact financial enrichment schema before changing production. Each run makes one Cloudflare AI request using fictitious transactions only. No customer documents are accessed.</p></div></div>
  <div className="grid grid3">
   {options.map(opt=>{const item=results[opt.id];return <div key={opt.id} className="card">
    <h3>{opt.label}</h3>
    <p className="muted">{item?item.schema_valid?'Schema accepted':'Schema rejected':'Not tested yet'}</p>
    {item&&<div>
      <p><strong>{item.accuracy?pct(item.accuracy.type_matches,item.accuracy.rows):'—'}</strong> transaction type matches</p>
      <p><strong>{item.accuracy?pct(item.accuracy.category_matches,item.accuracy.rows):'—'}</strong> category matches</p>
      <p><strong>{item.accuracy?pct(item.accuracy.name_matches,item.accuracy.rows):'—'}</strong> name preservation (identity already present in input)</p>
      <p><strong>{item.accuracy?pct(item.accuracy.subscription_matches,item.accuracy.rows):'—'}</strong> subscription-flag matches</p>
      <p className="muted">Latency {item.latency_ms==null?'not reported':(item.latency_ms/1000).toFixed(1)+' s'} · {item.estimated_neurons==null?'Neurons unavailable':item.estimated_neurons.toFixed(2)+' estimated neurons'}</p>
      <p className="muted">Tokens: {item.input_tokens??'—'} input / {item.output_tokens??'—'} output {item.reasoning_tokens!=null?'('+item.reasoning_tokens+' reasoning)':''}</p>
     </div>}
    <button className="btn" type="button" disabled={busy!==null} onClick={()=>void run(opt.id)}>{busy===opt.id?'Running one comparison…':item?'Run again (1 AI call)':'Test model (1 AI call)'}</button>
   </div>})}
  </div>
  {q&&b&&<p role="status" className="muted">{q.schema_valid&&b.schema_valid&&q.estimated_neurons!=null&&b.estimated_neurons!=null?('Lower-reasoning Qwen '+(q.estimated_neurons<=b.estimated_neurons?'estimated fewer':'estimated more')+' neurons than GPT-OSS on this fixture.'): 'At least one result lacked valid schema or provider token usage.'} This eight-row fixture is a smoke test, not certification for yearly statements or international banking formats.</p>}
  {error&&<p role="alert" className="status warn">{error}</p>}
  <p className="muted">The lower-reasoning Qwen test requests /no_think and caps output at 2,560 tokens; the hosted provider may ignore that instruction, so check actual usage and schema validity. The original Qwen result remains comparable to your previous run. Production statement enrichment now uses tuned Qwen3. These synthetic results cannot establish accuracy for arbitrary bank statements. Benchmarking does not alter the model, stored transactions, user quotas or Razorpay billing. Run only when free AI capacity is available.</p>
 </section>;
}
