import test from 'node:test';
import assert from 'node:assert/strict';
import {runSemanticBatches} from '../lib/processing/semantic-batches.mjs';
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
