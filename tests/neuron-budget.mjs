import assert from 'node:assert/strict';
import test from 'node:test';
import {estimateNeurons,usageFromPayload,secondsUntilUtcReset,selectAccountSlot,envForSlot} from '../lib/processing/neuron-budget.mjs';

const base={limit:10000,failoverThreshold:9500};
test('estimates Neurons with the documented rates, rounding up',()=>{
  assert.equal(estimateNeurons({inputTokens:0,outputTokens:0}),0);
  assert.equal(estimateNeurons({inputTokens:1000,outputTokens:100}),Math.ceil(9.091+2.7273));
  assert.equal(estimateNeurons({inputTokens:-1,outputTokens:5}),0);
  assert.equal(estimateNeurons({inputTokens:NaN,outputTokens:5}),0);
  assert.equal(estimateNeurons(),0);
});
test('reads provider usage and tolerates its absence',()=>{
  assert.deepEqual(usageFromPayload({result:{usage:{prompt_tokens:120,completion_tokens:30}}}),{inputTokens:120,outputTokens:30});
  assert.equal(usageFromPayload({result:{}}),null);
  assert.equal(usageFromPayload(null),null);
});
test('computes seconds to the next UTC midnight',()=>{
  assert.equal(secondsUntilUtcReset(new Date('2026-12-01T23:59:30Z')),30);
  assert.equal(secondsUntilUtcReset(new Date('2026-12-01T00:00:00Z')),86400);
  assert.equal(secondsUntilUtcReset(new Date('2026-12-31T12:00:00Z')),43200);
});
test('keeps the preferred account under the threshold',()=>{
  assert.deepEqual(selectAccountSlot({preferred:'vision',usage:{vision:9499,semantic:0},...base}),{slot:'vision',failedOver:false,paused:false});
});
test('fails semantic work over to the extraction account at 95%',()=>{
  const r=selectAccountSlot({preferred:'semantic',usage:{vision:100,semantic:9500},...base});
  assert.deepEqual(r,{slot:'vision',failedOver:true,paused:false});
});
test('never sends vision work to the description account by default',()=>{
  const r=selectAccountSlot({preferred:'vision',usage:{vision:9500,semantic:0},...base,now:new Date('2026-12-01T12:00:00Z')});
  assert.equal(r.paused,true);assert.equal(r.code,'daily_ai_quota_paused');assert.equal(r.retryAfterSeconds,43200);assert.equal(r.exhausted,false);
});
test('vision failover works only when explicitly allowed',()=>{
  const r=selectAccountSlot({preferred:'vision',usage:{vision:9600,semantic:10},...base,allowedFailover:{vision:['semantic'],semantic:[]}});
  assert.deepEqual(r,{slot:'semantic',failedOver:true,paused:false});
});
test('pauses cleanly when both accounts are spent',()=>{
  const r=selectAccountSlot({preferred:'semantic',usage:{vision:10000,semantic:10000},...base});
  assert.equal(r.paused,true);assert.equal(r.exhausted,true);
});
test('rejects unknown slots and builds slot credentials',()=>{
  assert.throws(()=>selectAccountSlot({preferred:'x',usage:{},...base}),RangeError);
  const env={BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID:'a',BANKVERTO_VISION_CLOUDFLARE_API_TOKEN:'ta',BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b',BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'tb'};
  const swapped=envForSlot(env,'semantic');
  assert.equal(swapped.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID,'b');assert.equal(swapped.BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN,'tb');
  assert.equal(env.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID,'a');
});
