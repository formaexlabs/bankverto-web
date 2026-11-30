import assert from 'node:assert/strict';
import test from 'node:test';
import {sealPageCheckpoint,openPageCheckpoint,isSafeContinuation} from '../lib/processing/page-checkpoint.mjs';

const binding={workspaceId:'workspace-a',documentId:'doc-a',jobId:'job-a',sha256:'a'.repeat(64),model:'gemma',page:1,pageCount:4};
const page={rows:[['2026-11-01','Synthetic transfer','12.30',null]],currency:'INR',openingBalance:null,closingBalance:'12.30'};

test('checkpoint ciphertext authenticates every source and tenant binding',()=>{
  const previous=process.env.BANKVERTO_PROCESSING_INPUT_KEY;
  process.env.BANKVERTO_PROCESSING_INPUT_KEY='11'.repeat(32);
  try {
    const a=sealPageCheckpoint(binding,page), b=sealPageCheckpoint(binding,page);
    assert.notEqual(a.nonce,b.nonce);
    assert(!JSON.stringify(a).includes('Synthetic transfer'));
    assert.deepEqual(openPageCheckpoint(binding,a),page);
    for(const [key,value] of Object.entries(binding)){
      assert.throws(()=>openPageCheckpoint({...binding,[key]:typeof value==='number'?value+1:value+'x'},a),{message:'checkpoint_integrity_failed'});
    }
    assert.throws(()=>openPageCheckpoint(binding,{...a,ciphertext:(a.ciphertext[0]==='A'?'B':'A')+a.ciphertext.slice(1)}),{message:'checkpoint_integrity_failed'});
    assert.throws(()=>openPageCheckpoint(binding,{...a,version:'legacy'}),{message:'checkpoint_integrity_failed'});
  }finally{
    if(previous===undefined) delete process.env.BANKVERTO_PROCESSING_INPUT_KEY;
    else process.env.BANKVERTO_PROCESSING_INPUT_KEY=previous;
  }
});

test('redelivery resumes an intact plan and never an explicit hard failure',()=>{
  const job={progress:40,continuations:1,continuation_units:2};
  const chunks=[{status:'completed'},{status:'completed'},{status:'queued'},{status:'queued'}];
  assert.equal(isSafeContinuation(job,chunks),true);
  assert.equal(isSafeContinuation(job,[]),false);
  assert.equal(isSafeContinuation({...job,continuations:0},chunks),true);
  assert.equal(isSafeContinuation({...job,continuations:0},[...chunks.slice(0,2),{status:'processing'},chunks[3]]),true);
  assert.equal(isSafeContinuation({...job,continuations:0},[...chunks.slice(0,2),{status:'failed'},chunks[3]]),false);
  assert.equal(isSafeContinuation({...job,progress:5},[{status:'processing'}]),true);
});
