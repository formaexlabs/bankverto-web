import assert from 'node:assert/strict';
import {liveBillingReadiness,serviceBridgeConfiguration} from '../lib/billing-readiness.ts';

const complete={
 VERCEL_ENV:'production',BANKVERTO_LIVE_CHECKOUT_ENABLED:'true',
 RAZORPAY_KEY_ID:'rzp_live_synthetic',RAZORPAY_KEY_SECRET:'synthetic-server-secret',
 RAZORPAY_WEBHOOK_SECRET:'synthetic-webhook-secret',
 BANKVERTO_SERVICES_MODAL_KEY:'synthetic-key',BANKVERTO_SERVICES_MODAL_SECRET:'synthetic-secret',BANKVERTO_SERVICES_URL:'https://processing-fixture.modal.run',BANKVERTO_SERVICES_SHARED_SECRET:'synthetic-bridge-secret',
};
assert.equal(liveBillingReadiness({}).ready,false);
assert.deepEqual(liveBillingReadiness(complete),{ready:true,missing:[]},'technical readiness does not invent or attest operator disclosures');
for(const key of Object.keys(complete))assert.equal(liveBillingReadiness({...complete,[key]:''}).ready,false,key);
for(const mode of ['preview','development','staging'])assert.equal(liveBillingReadiness({...complete,VERCEL_ENV:mode}).ready,false,'live checkout is production-only');
for(const key of ['rzp_test_synthetic','invalid'])assert.equal(liveBillingReadiness({...complete,RAZORPAY_KEY_ID:key}).ready,false,'test/invalid keys cannot reach live billing');
for(const enabled of ['false','1','TRUE'])assert.equal(liveBillingReadiness({...complete,BANKVERTO_LIVE_CHECKOUT_ENABLED:enabled}).ready,false,'the switch must be explicitly enabled');
for(const url of ['http://processing-fixture.modal.run','https://user:pass@processing-fixture.modal.run','https://processing-fixture.modal.run/?key=x','https://processing-fixture.modal.run/#secret','not-a-url'])assert.equal(liveBillingReadiness({...complete,BANKVERTO_SERVICES_URL:url}).ready,false,'bridge requires an HTTPS URL without embedded credentials or query');
assert.equal(liveBillingReadiness({...complete,RAZORPAY_KEY_ID:'',NEXT_PUBLIC_RAZORPAY_KEY_ID:'rzp_live_legacy'}).ready,true,'public key identifier fallback remains supported; secrets stay server-side');
assert.equal(liveBillingReadiness({...complete,RAZORPAY_KEY_ID:'rzp_test_server',NEXT_PUBLIC_RAZORPAY_KEY_ID:'rzp_live_legacy'}).ready,false,'an explicit test server key must not fall back to live');
console.log('PASS production-only live billing switch, required secrets, HTTPS bridge and test/preview rejection');

const modal={
 BANKVERTO_SERVICES_URL:'https://bankverto-services.modal.run',
 BANKVERTO_SERVICES_MODAL_KEY:'synthetic-proxy-key',
 BANKVERTO_SERVICES_MODAL_SECRET:'synthetic-proxy-secret',
 BANKVERTO_SERVICES_SHARED_SECRET:'synthetic-service-secret',
};
assert.equal(liveBillingReadiness({...complete,...modal}).ready,true);
assert.deepEqual(serviceBridgeConfiguration({...complete,...modal}),{
 base:modal.BANKVERTO_SERVICES_URL,
 headers:{Authorization:'Bearer synthetic-service-secret','Modal-Key':'synthetic-proxy-key','Modal-Secret':'synthetic-proxy-secret'},
});
for(const key of Object.keys(modal))assert.equal(liveBillingReadiness({...complete,...modal,[key]:''}).ready,false,key);
assert.equal(serviceBridgeConfiguration({...complete,...modal,BANKVERTO_SERVICES_URL:'https://untrusted.example.test'}),null);
