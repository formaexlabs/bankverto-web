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
  assert.equal(PROCESSING_CONFIG.descriptionPrimaryModel,'@cf/google/gemma-4-26b-a4b-it');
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

test('extra phantom items in model response are ignored without shifting valid rows',async context=>{
  const warnings=[];
  context.mock.method(console,'warn',(tag,payload)=>warnings.push({tag,payload}));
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
  const result=await provider.classifyTransactions(
    [{direction:'debit',rawNarration:'CARD ACME STORE',amount:'10.00',currency:'INR',workspaceType:'personal'}],
    undefined,
    {contextual:true,workspaceType:'personal'},
  );
  assert.equal(result.length,1);
  assert.equal(result[0].index,0);
  assert.equal(result[0].title,'Card Payment To Acme');
  assert.equal(warnings.length,0);
});

test('14 of 15 valid items are kept and only the 1 missing index is sent to fallback',async context=>{
  const warnings=[];
  const seen=[];
  context.mock.method(console,'warn',(tag,payload)=>warnings.push({tag,payload}));
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    const input=JSON.parse(body.messages[1].content);
    seen.push({model:url.split('/').slice(-2).join('/'),count:input.length,narrations:input.map(r=>r.raw_narration)});
    if(url.endsWith('/@cf/google/gemma-4-26b-a4b-it')){
      // Drop index 7 only
      const items=input.filter(r=>r.index!==7).map(r=>({
        index:r.index,
        clean_description:`Payment Item ${r.index}`,
        merchant_name:null,
        category_slug:'groceries',
        confidence:0.91,
        needs_review:false,
        review_reason:null,
      }));
      return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items})}}]}});
    }
    // Fallback receives ONLY the 1 missing row, indexed as 0
    return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
      index:0,
      clean_description:'Recovered Missing Row Seven',
      merchant_name:'SevenCo',
      category_slug:'food-and-dining',
      confidence:0.9,
      needs_review:false,
      review_reason:null,
    }]})}}]}});
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=Array.from({length:15},(_,i)=>({direction:'debit',rawNarration:`ROW ITEM ${i}`,amount:'10.00',currency:'INR',workspaceType:'personal'}));
  const result=await provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'});
  assert.equal(seen.length,2);
  assert.equal(seen[0].count,15);
  assert.equal(seen[1].count,1);
  assert.equal(seen[1].model,'meta/llama-3.1-8b-instruct-fp8-fast');
  assert.equal(result.length,15);
  assert.equal(result[7].index,7);
  assert.equal(result[7].title,'Recovered Missing Row Seven');
  assert.equal(result[7].category,'Food & Dining');
  const partial=warnings.find(w=>w.tag==='semantic_partial_length_mismatch');
  assert.ok(partial,'expected semantic_partial_length_mismatch telemetry');
  assert.deepEqual(partial.payload,{
    model:PROCESSING_CONFIG.descriptionPrimaryModel,
    expected:15,
    received:14,
    valid:14,
    missing:1,
    duplicate:0,
    outOfRange:0,
  });
});

test('0 valid items in contextual response throws invalid_output with httpStatus 200',async context=>{
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=[
    {direction:'debit',rawNarration:'ROW ZERO ALPHA',amount:'10.00',currency:'INR',workspaceType:'personal'},
    {direction:'debit',rawNarration:'ROW ONE BETA',amount:'20.00',currency:'INR',workspaceType:'personal'},
  ];
  context.mock.method(globalThis,'fetch',async()=>Response.json({
    success:true,
    result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[
      {clean_description:'No Idx A',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
    ]})}}]},
  }));
  await assert.rejects(
    ()=>provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'}),
    err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.cause==='field:items/rule:length_mismatch'&&err.httpStatus===200,
  );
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

test('duplicate, missing, or out-of-range indices are rejected cleanly without corrupting neighbors',async context=>{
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
      {index:99,clean_description:'Out Of Range A',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
      {index:-1,clean_description:'Out Of Range B',merchant_name:null,category_slug:'groceries',confidence:0.9,needs_review:false,review_reason:null},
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
      err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.cause===expectedCause&&err.httpStatus===200,
    );
    context.mock.restoreAll();
  }
});

test('recursive split child skips already-failed primary model',async context=>{
  const calls=[];
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    const input=JSON.parse(body.messages[1].content);
    const isPrimary=url.endsWith('/@cf/google/gemma-4-26b-a4b-it');
    calls.push({model:isPrimary?'primary':'fallback',count:input.length});
    if(isPrimary){
      return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[]})}}]}});
    }
    if(input.length>4){
      return Response.json({success:true,result:{choices:[{finish_reason:'length',message:{content:'{'}}]}});
    }
    return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:input.map(r=>({
      index:r.index,
      clean_description:`Split Ok ${r.index}`,
      merchant_name:null,
      category_slug:'groceries',
      confidence:0.9,
      needs_review:false,
      review_reason:null,
    }))})}}]}});
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=Array.from({length:8},(_,i)=>({direction:'debit',rawNarration:`SPLIT ROW ${i}`,amount:'10.00',currency:'INR',workspaceType:'personal'}));
  const result=await provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'});
  assert.equal(result.length,8);
  assert.equal(calls.filter(c=>c.model==='primary').length,1,'primary should be called only once, never on split children');
  assert.deepEqual(calls,[
    {model:'primary',count:8},
    {model:'fallback',count:8},
    {model:'fallback',count:4},
    {model:'fallback',count:4},
  ]);
});

test('per-row input omits duplicated category lists and prompt scopes unused workspace lens',async context=>{
  const captured=[];
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const body=JSON.parse(init.body);
    captured.push({system:body.messages[0].content,input:JSON.parse(body.messages[1].content)});
    return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
      index:0,
      clean_description:'Card Payment To Acme',
      merchant_name:'Acme',
      category_slug:'groceries',
      confidence:0.92,
      needs_review:false,
      review_reason:null,
    }]})}}]}});
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const [personalProposal]=await provider.classifyTransactions(
    [{direction:'debit',rawNarration:'CARD ACME STORE',amount:'10.00',currency:'INR',workspaceType:'personal'}],
    undefined,
    {contextual:true,workspaceType:'personal'},
  );
  assert.equal('allowed_category_slugs' in captured[0].input[0],false);
  assert.equal('allowed_categories' in captured[0].input[0],false);
  assert.match(captured[0].system,/"personal":\{/);
  assert.doesNotMatch(captured[0].system,/"ca":\{/);
  assert.deepEqual(personalProposal.ca,{voucherType:null,tallyPrimaryGroup:null,suggestedLedger:null,complianceTags:[]});

  const [caProposal]=await provider.classifyTransactions(
    [{direction:'debit',rawNarration:'CARD ACME STORE',amount:'10.00',currency:'INR',workspaceType:'ca'}],
    undefined,
    {contextual:true,workspaceType:'ca'},
  );
  assert.match(captured[1].system,/"ca":\{/);
  assert.doesNotMatch(captured[1].system,/"personal":\{/);
  assert.deepEqual(caProposal.personal,{cashflowType:null,subcategory:null,isSubscription:null});
});

test('maxConcurrency=2 runs 2 disjoint batches concurrently and shared 429 aborts further claims',async()=>{
  let inFlight=0,maxInFlight=0,claimCount=0;
  const savedBatches=[];
  const controller=new AbortController();
  const outcome=await runSemanticBatches({
    signal:controller.signal,
    maxBatches:4,
    maxConcurrency:2,
    consent:async()=>true,
    claim:async()=>{
      claimCount++;
      if(claimCount>4)return null;
      const base=(claimCount-1)*2;
      return {
        batch_id:`${claimCount}1111111-1111-1111-1111-111111111111`,
        source_sha256:'a'.repeat(64),
        rows:[
          {statement_sequence:base+1,direction:'debit',narration:`Batch ${claimCount} A`},
          {statement_sequence:base+2,direction:'debit',narration:`Batch ${claimCount} B`},
        ],
      };
    },
    classify:async(rows)=>{
      inFlight++;
      maxInFlight=Math.max(maxInFlight,inFlight);
      await new Promise(r=>setTimeout(r,20));
      inFlight--;
      if(rows[0].rawNarration.startsWith('Batch 2')){
        throw new WorkersAiError('provider_rate_limited',{httpStatus:429,subStage:'provider'});
      }
      return rows.map((r,index)=>({index,category:'Groceries',title:'Grocery',kind:'merchant_purchase',isP2p:false,confidence:0.9}));
    },
    save:async(payload,items)=>{savedBatches.push(payload.batch_id);return items.length;},
  });
  assert.equal(maxInFlight,2);
  assert.equal(claimCount,2,'shared 429 must stop claiming wave 2');
  assert.equal(outcome,'interrupted');
  assert.deepEqual(savedBatches,['11111111-1111-1111-1111-111111111111']);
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

test('fallback partial length_mismatch with missingRows > 2 splits on fallback without throwing undefined',async context=>{
  const calls=[];
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    const input=JSON.parse(body.messages[1].content);
    const isPrimary=url.endsWith('/@cf/google/gemma-4-26b-a4b-it');
    calls.push({model:isPrimary?'primary':'fallback',count:input.length});
    if(isPrimary){
      return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[]})}}]}});
    }
    if(input.length===4){
      // Return only index 0 -> 3 missing rows must split into 2 + 1 on fallback
      return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
        index:0,
        clean_description:'Fallback Kept Zero',
        merchant_name:null,
        category_slug:'groceries',
        confidence:0.9,
        needs_review:false,
        review_reason:null,
      }]})}}]}});
    }
    return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:input.map(r=>({
      index:r.index,
      clean_description:`Fallback Split ${r.raw_narration}`,
      merchant_name:null,
      category_slug:'groceries',
      confidence:0.9,
      needs_review:false,
      review_reason:null,
    }))})}}]}});
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const rows=Array.from({length:4},(_,i)=>({direction:'debit',rawNarration:`FBROW ${i}`,amount:'10.00',currency:'INR',workspaceType:'personal'}));
  const result=await provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'});
  assert.equal(result.length,4);
  assert.equal(result[0].title,'Fallback Kept Zero');
  assert.deepEqual(calls,[
    {model:'primary',count:4},
    {model:'fallback',count:4},
    {model:'fallback',count:2},
    {model:'fallback',count:1},
  ]);
});

test('unrecoverable fallback parse error propagates actual non-200 response.status',async context=>{
  context.mock.method(globalThis,'fetch',async()=>new Response(
    JSON.stringify({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[]})}}]}}),
    {status:206,headers:{'Content-Type':'application/json'}},
  ));
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  await assert.rejects(
    ()=>provider.classifyTransactions(
      [
        {direction:'debit',rawNarration:'ROW A',amount:'10.00',currency:'INR',workspaceType:'personal'},
        {direction:'debit',rawNarration:'ROW B',amount:'20.00',currency:'INR',workspaceType:'personal'},
      ],
      undefined,
      {contextual:true,workspaceType:'personal'},
    ),
    err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.httpStatus===206&&err.subStage==='parse',
  );
});

test('fallback partial length_mismatch with missingRows <= 2 terminates cleanly with typed WorkersAiError',async context=>{
  let calls=0;
  context.mock.method(globalThis,'fetch',async(url)=>{
    calls++;
    const isPrimary=url.endsWith('/@cf/google/gemma-4-26b-a4b-it');
    if(isPrimary){
      return new Response(
        JSON.stringify({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[]})}}]}}),
        {status:201,headers:{'Content-Type':'application/json'}},
      );
    }
    // Fallback returns only 1 of 2 rows -> missingRows.length === 1 (<= 2), must stop with typed error
    return new Response(
      JSON.stringify({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
        index:0,
        clean_description:'Only One Of Two',
        merchant_name:null,
        category_slug:'groceries',
        confidence:0.9,
        needs_review:false,
        review_reason:null,
      }]})}}]}}),
      {status:201,headers:{'Content-Type':'application/json'}},
    );
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  await assert.rejects(
    ()=>provider.classifyTransactions(
      [
        {direction:'debit',rawNarration:'ROW ONE',amount:'10.00',currency:'INR',workspaceType:'personal'},
        {direction:'debit',rawNarration:'ROW TWO',amount:'20.00',currency:'INR',workspaceType:'personal'},
      ],
      undefined,
      {contextual:true,workspaceType:'personal'},
    ),
    err=>err instanceof WorkersAiError&&err.message==='invalid_output'&&err.httpStatus===201&&err.subStage==='parse'&&err.cause==='field:items/rule:length_mismatch',
  );
  assert.equal(calls,2);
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

test('clean Gemma 4 contextual response sends enable_thinking false, json_object, and zero 8B calls',async context=>{
  const seen=[];
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    seen.push({
      model:url.split('/').slice(-2).join('/'),
      enableThinking:body.chat_template_kwargs?.enable_thinking,
      responseFormat:body.response_format?.type,
    });
    return Response.json({
      success:true,
      result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
        index:0,
        clean_description:'UPI Payment To Acme',
        merchant_name:'Acme',
        category_slug:'groceries',
        confidence:0.93,
        needs_review:false,
        review_reason:null,
      }]})}}]},
    });
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  const result=await provider.classifyTransactions(
    [{direction:'debit',rawNarration:'UPI ACME STORE',amount:'10.00',currency:'INR',workspaceType:'personal'}],
    undefined,
    {contextual:true,workspaceType:'personal'},
  );
  assert.equal(result.length,1);
  assert.equal(result[0].model,'@cf/google/gemma-4-26b-a4b-it');
  assert.deepEqual(seen,[{
    model:'google/gemma-4-26b-a4b-it',
    enableThinking:false,
    responseFormat:'json_object',
  }]);
});

test('Gemma 4 output_truncated falls back cleanly to 8B and splitSkip never throws undefined',async context=>{
  const calls=[];
  const warnings=[];
  context.mock.method(console,'warn',(tag,payload)=>warnings.push({tag,payload}));
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    const input=JSON.parse(body.messages[1].content);
    const isPrimary=url.endsWith('/@cf/google/gemma-4-26b-a4b-it');
    calls.push({model:isPrimary?'gemma':'8b',count:input.length});
    if(isPrimary){
      return Response.json({
        success:true,
        result:{choices:[{finish_reason:'length',message:{content:'{',reasoning:'secret thinking text'}}]},
      });
    }
    if(input.length>2){
      return Response.json({
        success:true,
        result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
          index:0,
          clean_description:'Fallback Kept Zero',
          merchant_name:null,
          category_slug:'groceries',
          confidence:0.9,
          needs_review:false,
          review_reason:null,
        }]})}}]},
      });
    }
    return Response.json({
      success:true,
      result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:input.map(r=>({
        index:r.index,
        clean_description:`Recovered ${r.index}`,
        merchant_name:null,
        category_slug:'groceries',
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
  const rows=Array.from({length:4},(_,i)=>({direction:'debit',rawNarration:`GEMMA TRUNC ${i}`,amount:'10.00',currency:'INR',workspaceType:'personal'}));
  const result=await provider.classifyTransactions(rows,undefined,{contextual:true,workspaceType:'personal'});
  assert.equal(result.length,4);
  assert.deepEqual(calls,[
    {model:'gemma',count:4},
    {model:'8b',count:4},
    {model:'8b',count:2},
    {model:'8b',count:1},
  ]);
  const reasoningWarn=warnings.find(w=>w.tag==='workers_ai_unexpected_reasoning');
  assert.ok(reasoningWarn,'expected numeric-only workers_ai_unexpected_reasoning warning');
  assert.equal(reasoningWarn.payload.reasoningLen,'secret thinking text'.length);
  assert.doesNotMatch(JSON.stringify(reasoningWarn.payload),/secret thinking text/i);
});

test('maxConcurrency=4 runs wave 1 (4 disjoint) then wave 2 (1), and 1 of 4 hitting 429 still saves 3 and stops wave 2',async()=>{
  // Happy path: 5 batches across 2 waves (4 then 1), strictly disjoint sequences
  let inFlight=0,maxInFlight=0,claimCount=0;
  const seenSeqs=new Set();
  const savedAll=[];
  const okOutcome=await runSemanticBatches({
    signal:new AbortController().signal,
    maxBatches:5,
    maxConcurrency:4,
    consent:async()=>true,
    claim:async()=>{
      claimCount++;
      if(claimCount>5)return null;
      const base=(claimCount-1)*2;
      return {
        batch_id:`${claimCount}2222222-2222-2222-2222-222222222222`,
        source_sha256:'a'.repeat(64),
        rows:[
          {statement_sequence:base+1,direction:'debit',narration:`Ok ${claimCount} A`},
          {statement_sequence:base+2,direction:'debit',narration:`Ok ${claimCount} B`},
        ],
      };
    },
    classify:async(rows)=>{
      inFlight++;
      maxInFlight=Math.max(maxInFlight,inFlight);
      await new Promise(r=>setTimeout(r,20));
      inFlight--;
      return rows.map((r,index)=>({index,category:'Groceries',title:'Grocery',kind:'merchant_purchase',isP2p:false,confidence:0.9}));
    },
    save:async(payload,items)=>{
      for(const p of items){assert.ok(!seenSeqs.has(p.sequence));seenSeqs.add(p.sequence);}
      savedAll.push(payload.batch_id);
      return items.length;
    },
  });
  assert.equal(okOutcome,'continue');
  assert.equal(maxInFlight,4);
  assert.equal(savedAll.length,5);
  assert.equal(seenSeqs.size,10);

  // Fault path: 1 of 4 hits 429 -> other 3 still save and wave 2 is aborted
  let claim2=0,inFlight2=0,maxInFlight2=0;
  const saved2=[];
  const errOutcome=await runSemanticBatches({
    signal:new AbortController().signal,
    maxBatches:5,
    maxConcurrency:4,
    consent:async()=>true,
    claim:async()=>{
      claim2++;
      if(claim2>5)return null;
      const base=(claim2-1)*2;
      return {
        batch_id:`${claim2}3333333-3333-3333-3333-333333333333`,
        source_sha256:'a'.repeat(64),
        rows:[
          {statement_sequence:base+1,direction:'debit',narration:`Err ${claim2} A`},
          {statement_sequence:base+2,direction:'debit',narration:`Err ${claim2} B`},
        ],
      };
    },
    classify:async(rows)=>{
      inFlight2++;
      maxInFlight2=Math.max(maxInFlight2,inFlight2);
      await new Promise(r=>setTimeout(r,20));
      inFlight2--;
      if(rows[0].rawNarration.startsWith('Err 3')){
        throw new WorkersAiError('provider_rate_limited',{httpStatus:429,subStage:'provider'});
      }
      return rows.map((r,index)=>({index,category:'Groceries',title:'Grocery',kind:'merchant_purchase',isP2p:false,confidence:0.9}));
    },
    save:async(payload,items)=>{saved2.push(payload.batch_id);return items.length;},
  });
  assert.equal(maxInFlight2,4);
  assert.equal(claim2,4,'429 in wave 1 must abort claiming wave 2');
  assert.equal(errOutcome,'interrupted');
  assert.deepEqual(saved2,[
    '13333333-3333-3333-3333-333333333333',
    '23333333-3333-3333-3333-333333333333',
    '43333333-3333-3333-3333-333333333333',
  ]);
});

test('contextual partial Gemma 4 mismatch followed by fallback output_truncated rethrows typed WorkersAiError',async context=>{
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    const input=JSON.parse(body.messages[1].content);
    if(url.endsWith('/@cf/google/gemma-4-26b-a4b-it')){
      // Return only index 0 of 2 -> row 1 goes to fallback
      return new Response(
        JSON.stringify({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{
          index:0,
          clean_description:'Kept Row Zero',
          merchant_name:null,
          category_slug:'groceries',
          confidence:0.9,
          needs_review:false,
          review_reason:null,
        }]})}}]}}),
        {status:200,headers:{'Content-Type':'application/json'}},
      );
    }
    // Fallback truncates on the missing row (and if retried on the parent chunk)
    return new Response(
      JSON.stringify({success:true,result:{choices:[{finish_reason:'length',message:{content:'{'}}]}}),
      {status:202,headers:{'Content-Type':'application/json'}},
    );
  });
  const provider=createStatementWorkersAi({
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token',
  });
  await assert.rejects(
    ()=>provider.classifyTransactions(
      [
        {direction:'debit',rawNarration:'PARTIAL TRUNC A',amount:'10.00',currency:'INR',workspaceType:'personal'},
        {direction:'debit',rawNarration:'PARTIAL TRUNC B',amount:'20.00',currency:'INR',workspaceType:'personal'},
      ],
      undefined,
      {contextual:true,workspaceType:'personal'},
    ),
    err=>err instanceof WorkersAiError&&err.message==='output_truncated'&&err.httpStatus===202&&err.model==='@cf/meta/llama-3.1-8b-instruct-fp8-fast'&&err.subStage==='parse',
  );
});
