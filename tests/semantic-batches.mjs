import test from 'node:test';
import assert from 'node:assert/strict';
import {runSemanticBatches, normalizeTransactionIntent} from '../lib/processing/semantic-batches.mjs';
import {PROCESSING_CONFIG} from '../lib/processing/config.ts';
import {createStatementWorkersAi, WorkersAiError} from '../lib/processing/workers-ai.mjs';
function fixture(count){
  let cursor=0,calls=0,consented=true;const attempted=new Set(),saved=new Set();
  const controller=new AbortController();
  const options={signal:controller.signal,consent:async()=>consented,claim:async()=>{
    if(cursor===count)return null;
    const rows=[];
    while(cursor<count&&rows.length<20){const sequence=++cursor;assert.ok(!attempted.has(sequence));attempted.add(sequence);rows.push({statement_sequence:sequence,direction:'debit',narration:'Synthetic merchant'});}
    return {batch_id:'11111111-1111-1111-1111-111111111111',source_sha256:'a'.repeat(64),rows};
  },classify:async rows=>{calls++;return rows.map((r,index)=>({index,category:'Groceries',title:'Grocery purchase',evidence:'Synthetic merchant',kind:'merchant_purchase',isP2p:false,confidence:.9}));},
  save:async (payload,items)=>{for(const p of items){assert.ok(!saved.has(p.sequence));saved.add(p.sequence);}return items.length;}};
  return {options,attempted,saved,calls:()=>calls,withdraw:()=>{consented=false},controller};
}
test('bounded continuation visits all 10000 synthetic transactions without replay',async()=>{
  const x=fixture(10000);let invocations=0,outcome;
  do{outcome=await runSemanticBatches(x.options);invocations++;assert.ok(invocations<100);}while(outcome==='continue');
  assert.equal(outcome,'complete');assert.equal(x.attempted.size,10000);assert.equal(x.saved.size,10000);assert.equal(x.calls(),500);
});
test('no claims or provider calls without current consent',async()=>{
  const x=fixture(100);x.withdraw();assert.equal(await runSemanticBatches(x.options),'consent_required');assert.equal(x.attempted.size,0);assert.equal(x.calls(),0);
});
test('uncertain provider failure stops continuation without replaying claimed rows',async()=>{
  const x=fixture(100);const classify=x.options.classify;
  x.options.classify=async()=>{throw Error('timeout')};
  assert.equal(await runSemanticBatches(x.options),'interrupted');assert.equal(x.attempted.size,20);assert.equal(x.saved.size,0);
  x.options.classify=classify;
  assert.equal(await runSemanticBatches(x.options),'complete');assert.equal(x.saved.size,80);assert.equal(x.attempted.size,100);
});
test('consent withdrawn after claim prevents paid request',async()=>{
  const x=fixture(20);const claim=x.options.claim;x.options.claim=async()=>{const p=await claim();x.withdraw();return p;};
  assert.equal(await runSemanticBatches(x.options),'interrupted');assert.equal(x.calls(),0);
});

test('consent withdrawn during inference prevents persistence and leaves the attempt interrupted',async()=>{
  const x=fixture(40);const classify=x.options.classify;
  x.options.classify=async rows=>{const result=await classify(rows);x.withdraw();return result;};
  assert.equal(await runSemanticBatches(x.options),'interrupted');
  assert.equal(x.calls(),1);assert.equal(x.attempted.size,20);assert.equal(x.saved.size,0);
});
test('budget expiry during the post-inference consent check prevents persistence',async()=>{
  const x=fixture(20);let checks=0;
  x.options.consent=async()=>{if(++checks===3)x.controller.abort();return true;};
  assert.equal(await runSemanticBatches(x.options),'interrupted');
  assert.equal(x.calls(),1);assert.equal(x.saved.size,0);
});
test('insufficient remaining inference window does not claim another batch',async()=>{
  const x=fixture(40);x.options.mayClaim=()=>x.calls()===0;
  assert.equal(await runSemanticBatches(x.options),'continue');
  assert.equal(x.attempted.size,20);assert.equal(x.saved.size,20);
});

test('normalizeTransactionIntent maps prompt labels to DB CHECK enum values',()=>{
  const allowed=new Set(['purchase','transfer_in','transfer_out','salary','refund','emi','subscription','cash','fee','tax','investment','other']);
  const cases=[
    ['Merchant Purchase','debit','purchase'],
    ['P2P Transfer','debit','transfer_out'],
    ['P2P Transfer','credit','transfer_in'],
    ['Bank Transfer','credit','transfer_in'],
    ['EMI / Mandate','debit','emi'],
    ['Tax / Statutory','debit','tax'],
    ['Cheque','debit','transfer_out'],
    ['ATM / Cash','debit','cash'],
    ['Self-Transfer','debit','transfer_out'],
    ['Credit Card Bill','debit','transfer_out'],
    ['Bank Fee / Interest','debit','fee'],
    ['Forex / International','debit','purchase'],
    ['Refund / Reversal','credit','refund'],
    ['Salary / Payroll','credit','salary'],
    ['Investment / Brokerage','debit','investment'],
    ['Unknown','debit','other'],
  ];
  for(const [label,dir,expected] of cases){
    const mapped=normalizeTransactionIntent(label,dir);
    assert.equal(mapped,expected,label+' ('+dir+')');
    assert.ok(allowed.has(mapped));
  }
});

test('provider and save failures emit safe structured diagnostics without narrations or PII',async()=>{
  const events=[];
  const secretNarration='UPI/998877665544/secretperson@okaxis/SecretMemo';
  const x=fixture(20);
  x.options.claim=async()=>({
    batch_id:'22222222-2222-2222-2222-222222222222',
    source_sha256:'b'.repeat(64),
    rows:[{statement_sequence:1,direction:'debit',narration:secretNarration}],
  });
  x.options.diagnostic=e=>events.push(e);
  x.options.classify=async()=>{throw new WorkersAiError('provider_rate_limited',{httpStatus:429,model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',subStage:'provider'});};
  assert.equal(await runSemanticBatches(x.options),'interrupted');
  assert.equal(events.length,1);
  assert.equal(events[0].outcome,'claimed_batch_interrupted');
  assert.equal(events[0].subStage,'provider');
  assert.equal(events[0].errorCode,'provider_rate_limited');
  assert.equal(events[0].httpStatus,429);
  assert.equal(events[0].model,'@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(events[0].batchSize,1);
  assert.equal(typeof events[0].latencyMs,'number');
  assert.doesNotMatch(JSON.stringify(events[0]),/secretperson|998877665544|SecretMemo/i);

  const saveEvents=[];
  const y=fixture(20);
  y.options.claim=x.options.claim;
  y.options.diagnostic=e=>saveEvents.push(e);
  y.options.classify=async rows=>rows.map((_,index)=>({index,category:'Groceries',title:'Grocery purchase',transactionIntent:'Merchant Purchase',kind:'merchant_purchase',isP2p:false,confidence:.9}));
  y.options.save=async(_payload,proposals)=>{
    assert.equal(proposals[0].transaction_intent,'purchase');
    throw Object.assign(Error('semantic_save_failed'),{code:'23514',subStage:'save'});
  };
  assert.equal(await runSemanticBatches(y.options),'interrupted');
  assert.equal(saveEvents[0].subStage,'save');
  assert.equal(saveEvents[0].errorCode,'23514');
  assert.doesNotMatch(JSON.stringify(saveEvents[0]),/secretperson|998877665544|SecretMemo/i);

  // Safe cause detail is passed through; narration-like cause text is dropped.
  const detailEvents=[];
  const z=fixture(20);
  z.options.claim=x.options.claim;
  z.options.diagnostic=e=>detailEvents.push(e);
  z.options.classify=async()=>{throw new WorkersAiError('invalid_output',{cause:'invalid_semantic_wrapper',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',subStage:'parse'});};
  assert.equal(await runSemanticBatches(z.options),'interrupted');
  assert.equal(detailEvents[0].errorDetail,'invalid_semantic_wrapper');

  const leakEvents=[];
  const w=fixture(20);
  w.options.claim=x.options.claim;
  w.options.diagnostic=e=>leakEvents.push(e);
  w.options.classify=async()=>{throw new WorkersAiError('invalid_output',{cause:'UPI/998877665544/secretperson@okaxis',subStage:'parse'});};
  assert.equal(await runSemanticBatches(w.options),'interrupted');
  assert.equal(leakEvents[0].errorDetail,undefined);
  assert.doesNotMatch(JSON.stringify(leakEvents[0]),/secretperson|998877665544|okaxis/i);
});

test('description primary and fallback models are distinct active Workers AI models',()=>{
  assert.notEqual(PROCESSING_CONFIG.descriptionPrimaryModel,PROCESSING_CONFIG.descriptionFallbackModel);
  assert.notEqual(PROCESSING_CONFIG.descriptionPrimaryModel,'@cf/meta/llama-3.1-8b-instruct-fast');
  assert.notEqual(PROCESSING_CONFIG.descriptionFallbackModel,'@cf/meta/llama-3.1-8b-instruct-fast');
  assert.equal(PROCESSING_CONFIG.descriptionFallbackModel,'@cf/meta/llama-3.1-8b-instruct-fp8-fast');
});

test('contextual classifyTransactions passes explicit max_completion_tokens headroom and 15-item chunks',async context=>{
  const seen=[];
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const body=JSON.parse(init.body);
    const items=JSON.parse(body.messages[1].content);
    seen.push({count:items.length,maxCompletionTokens:body.max_completion_tokens});
    return Response.json({
      success:true,
      result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:items.map((item)=>({
        index:item.index,
        clean_description:'Card Payment To Acme',
        merchant_name:'Acme',
        category_slug:'groceries',
        payment_rail:'card',
        purpose_context:'Store purchase',
        transaction_intent:'Merchant Purchase',
        confidence:0.9,
        needs_review:false,
        review_reason:null,
      }))})}}]},
    });
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=Array.from({length:20},(_,i)=>({direction:'debit',rawNarration:`CARD ACME STORE ${i}`,amount:'10.00',currency:'INR',workspaceType:'personal'}));
  await provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'});
  assert.deepEqual(seen.map(s=>s.count),[15,5]);
  assert.ok(seen[0].maxCompletionTokens>=15*320);
  assert.ok(seen[1].maxCompletionTokens>=1200);
});

test('extra items in model response are rejected rather than shifting or persisting phantom rows',async context=>{
  context.mock.method(globalThis,'fetch',async()=>Response.json({
    success:true,
    result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[
      {index:0,clean_description:'Card Payment To Acme',merchant_name:'Acme',category_slug:'groceries',confidence:0.92,needs_review:false,review_reason:null},
      {index:1,clean_description:'Extra Phantom Item',merchant_name:'Phantom',category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
    ]})}}]},
  }));
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  await assert.rejects(
    ()=>provider.classifyTransactions(
      [{direction:'debit',rawNarration:'CARD ACME STORE',amount:'10.00',currency:'INR',workspaceType:'personal'}],
      undefined,
      {contextual:true,workspaceType:'personal'},
    ),
    err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.cause==='field:items/rule:length_mismatch',
  );
});

test('dropped item in contextual response is rejected without shifting onto chunk[0]',async context=>{
  const makeItem=(index,desc)=>({index,clean_description:desc,merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null});
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=[
    {direction:'debit',rawNarration:'ROW ZERO ALPHA',amount:'10.00',currency:'INR',workspaceType:'personal'},
    {direction:'debit',rawNarration:'ROW ONE BETA',amount:'20.00',currency:'INR',workspaceType:'personal'},
    {direction:'debit',rawNarration:'ROW TWO GAMMA',amount:'30.00',currency:'INR',workspaceType:'personal'},
  ];
  for(const payload of [
    [makeItem(1,'Meaning One'),makeItem(2,'Meaning Two')],
    [{clean_description:'Meaning One',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},{clean_description:'Meaning Two',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null}],
  ]){
    context.mock.method(globalThis,'fetch',async()=>Response.json({
      success:true,
      result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:payload})}}]},
    }));
    await assert.rejects(
      ()=>provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'}),
      err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.cause==='field:items/rule:length_mismatch',
    );
    context.mock.restoreAll();
  }
});

test('reordered valid unique indices map each meaning to its exact chunk row',async context=>{
  context.mock.method(globalThis,'fetch',async()=>Response.json({
    success:true,
    result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[
      {index:1,clean_description:'Meaning For Row One',merchant_name:'Beta',category_slug:'food-and-dining',confidence:0.92,needs_review:false,review_reason:null},
      {index:0,clean_description:'Meaning For Row Zero',merchant_name:'Alpha',category_slug:'groceries',confidence:0.94,needs_review:false,review_reason:null},
    ]})}}]},
  }));
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const result=await provider.classifyTransactions(
    [
      {direction:'debit',rawNarration:'ROW ZERO ALPHA',amount:'10.00',currency:'INR',workspaceType:'personal'},
      {direction:'debit',rawNarration:'ROW ONE BETA',amount:'20.00',currency:'INR',workspaceType:'personal'},
    ],
    undefined,
    {contextual:true,workspaceType:'personal'},
  );
  assert.deepEqual(result.map(r=>[r.index,r.title,r.category]),[
    [0,'Meaning For Row Zero','Groceries'],
    [1,'Meaning For Row One','Food & Dining'],
  ]);
});

test('duplicate, missing, or non-integer indices in contextual response are rejected',async context=>{
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=[
    {direction:'debit',rawNarration:'ROW ZERO ALPHA',amount:'10.00',currency:'INR',workspaceType:'personal'},
    {direction:'debit',rawNarration:'ROW ONE BETA',amount:'20.00',currency:'INR',workspaceType:'personal'},
  ];
  const badPayloads=[
    [
      {index:0,clean_description:'Dup A',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      {index:0,clean_description:'Dup B',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      'field:index/rule:duplicate_index',
    ],
    [
      {clean_description:'Missing Idx A',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      {index:1,clean_description:'Valid B',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      'field:index/rule:invalid_index',
    ],
    [
      {index:'0',clean_description:'String Idx A',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      {index:1,clean_description:'Valid B',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      'field:index/rule:invalid_index',
    ],
  ];
  for(const [a,b,expectedCause] of badPayloads){
    context.mock.method(globalThis,'fetch',async()=>Response.json({
      success:true,
      result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[a,b]})}}]},
    }));
    await assert.rejects(
      ()=>provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'}),
      err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.cause===expectedCause,
    );
    context.mock.restoreAll();
  }
});

test('all-invalid semantic items preserve model, subStage parse, and static PII-free rule detail',async context=>{
  const secret='SecretVendor99887766';
  const warnings=[];
  const origWarn=console.warn;
  console.warn=(...args)=>warnings.push(args);
  try{
    context.mock.method(globalThis,'fetch',async()=>Response.json({
      success:true,
      result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[
        {index:0,clean_description:`Payment ${secret}`,merchant_name:secret,category_slug:'groceries',confidence:'0.9'},
      ]})}}]},
    }));
    const provider=createStatementWorkersAi({
      BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
      BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
    });
    await assert.rejects(
      ()=>provider.classifyTransactions(
        [{direction:'debit',rawNarration:`CARD ${secret}`,amount:'10.00',currency:'INR',workspaceType:'personal'}],
        undefined,
        {contextual:true,workspaceType:'personal'},
      ),
      err=>{
        assert.ok(err instanceof WorkersAiError);
        assert.equal(err.message,'invalid_output');
        assert.equal(err.subStage,'parse');
        assert.equal(err.model,PROCESSING_CONFIG.descriptionFallbackModel);
        assert.match(String(err.cause),/^field:[a-z_]+\/rule:[a-z_]+/);
        assert.match(String(err.cause),/^[a-z0-9_.:/=-]{1,120}$/i);
        assert.doesNotMatch(String(err.cause),/SecretVendor|99887766/i);
        return true;
      },
    );
    const fallbackWarn=warnings.find(w=>w[0]==='semantic_primary_model_fallback');
    assert.ok(fallbackWarn,'expected semantic_primary_model_fallback warning');
    assert.equal(fallbackWarn[1].primaryModel,PROCESSING_CONFIG.descriptionPrimaryModel);
    assert.match(String(fallbackWarn[1].errorDetail),/^field:[a-z_]+\/rule:[a-z_]+/);
    assert.doesNotMatch(JSON.stringify(fallbackWarn[1]),/SecretVendor|99887766/i);
  }finally{
    console.warn=origWarn;
  }
});

test('non-WorkersAiError unknown_error preserves static err_type without leaking message',async()=>{
  const events=[];
  const x=fixture(20);
  x.options.diagnostic=e=>events.push(e);
  x.options.classify=async()=>{throw new TypeError("Cannot read properties of undefined (reading 'secretperson')");};
  assert.equal(await runSemanticBatches(x.options),'interrupted');
  assert.equal(events[0].errorCode,'unknown_error');
  assert.equal(events[0].errorDetail,'err_type:TypeError');
  assert.doesNotMatch(JSON.stringify(events[0]),/secretperson/i);
});
