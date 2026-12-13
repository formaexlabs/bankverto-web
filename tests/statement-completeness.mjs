import test from 'node:test';
import assert from 'node:assert/strict';
import {assertPagePlan,assertPageCoverage,collectModelStatementLabels,balanceLabelKey} from '../lib/processing/page-checkpoint-coverage.mjs';

function fixture(n) {
  const chunks=Array.from({length:n},(_,i)=>({id:'chunk-'+i,chunk_index:i,page_start:i+1,page_end:i+1,status:'completed',checkpoint:{ciphertext:'synthetic'}}));
  const pages=chunks.map(c=>({number:c.page_start,count:n,rowCount:2,coverage:'transactions'}));
  const rows=pages.flatMap(p=>[1,2].map(r=>({page:p.number,pageRow:r,amount:'0.0001',direction:'credit',balance:null})));
  return {chunks,pages,rows};
}

test('50/50 and 200/200 pages require all durable checkpoints and exact source positions',()=>{
  for(const n of [50,200]){
    const {chunks,pages,rows}=fixture(n);
    assert.doesNotThrow(()=>assertPagePlan(n,chunks,true));
    assert.doesNotThrow(()=>assertPageCoverage(n,pages,rows));
    for(const i of [0,37,n-1]){
      assert.throws(()=>assertPagePlan(n,chunks.filter((_,j)=>j!==i),true),{message:'page_checkpoint_incomplete'});
      assert.throws(()=>assertPagePlan(n,chunks.map((c,j)=>j===i?{...c,status:'processing'}:c),true),{message:'page_checkpoint_incomplete'});
      assert.throws(()=>assertPageCoverage(n,pages,rows.filter(r=>r.page!==i+1)),{message:'page_checkpoint_incomplete'});
    }
    assert.throws(()=>assertPagePlan(n,[chunks[0],...chunks.slice(0,-1)],true),{message:'page_checkpoint_incomplete'});
    assert.throws(()=>assertPageCoverage(n,pages,[...rows,rows[0]]),{message:'page_checkpoint_incomplete'});
  }
});

test('empty page requires independent negative classification; repeated transactions remain distinct',()=>{
  const {pages,rows}=fixture(3);
  const p=pages.map(x=>x.number===2?{...x,rowCount:0,coverage:'no_transactions'}:x);
  const r=rows.filter(x=>x.page!==2);
  assert.doesNotThrow(()=>assertPageCoverage(3,p,r));
  for(const coverage of ['unavailable','transactions',undefined]){
    assert.throws(()=>assertPageCoverage(3,p.map(x=>x.number===2?{...x,coverage}:x),r),{message:'page_checkpoint_incomplete'});
  }
});

test('model-provided balances do not require a running-balance chain or any transactions',()=>{
  assert.deepEqual(collectModelStatementLabels(['0.0000'],['999.0001'],['0']),{
    opening_balance:'0.0000',closing_balance:'999.0001',
    opening_balance_source:'statement_label_model',closing_balance_source:'statement_label_model',
    opening_balance_check:'unverifiable',closing_balance_check:'unverifiable',net_change_check:'unavailable',
  });
  assert.equal(collectModelStatementLabels([],[],['100.00']).opening_balance,'100.00');
  assert.equal(collectModelStatementLabels([],[],['0']).opening_balance,'0');
  assert.equal(collectModelStatementLabels([],[],[]).opening_balance_check,'unavailable');
});

test('ambiguous or malformed optional label evidence is not an extraction failure',()=>{
  assert.equal(collectModelStatementLabels(['10'],['300'],['20']).opening_balance_check,'ambiguous');
  assert.equal(collectModelStatementLabels(['10'],['300'],['20']).closing_balance,'300');
  assert.equal(collectModelStatementLabels(['bad','10'],['unknown']).opening_balance,'10');
  assert.equal(collectModelStatementLabels(['bad'],['unknown']).closing_balance_check,'unavailable');
  assert.equal(balanceLabelKey('-00.0000'),'0');
  assert.equal(balanceLabelKey('9007199254740991.0001'),'9007199254740991.0001');
  assert.equal(balanceLabelKey('9007199254740991.0002'),'9007199254740991.0002');
});

test('vision worker persistence calls the metadata collector without financial rows or balance arithmetic',async()=>{
  const {readFileSync}=await import('node:fs');
  const job=readFileSync(new URL('../lib/processing/statement-job.ts',import.meta.url),'utf8');
  assert.match(job,/collectModelStatementLabels\(openingBalanceLabels,closingBalanceLabels,broughtForwardLabels\)/);
  assert.doesNotMatch(job,/checkRunningBalances|reconcileStatementEndpoints|resolveBroughtForwardOpening|extraction_balance_mismatch/);
  assert.match(job,/p_financial: \{[\s\S]*?\.\.\.safeFinancialLabels/);
});
