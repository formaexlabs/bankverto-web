import test from 'node:test';
import assert from 'node:assert/strict';
import {assertPagePlan,assertPageCoverage,checkRunningBalances} from '../lib/processing/statement-completeness.mjs';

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

test('exact four-place arithmetic spans page boundaries and allows reversed printed order',()=>{
  const rows=[
    {page:1,amount:'0.0001',direction:'credit',balance:'9007199254740991.0001'},
    {page:1,amount:'0.0002',direction:'credit',balance:null},
    {page:2,amount:'0.0001',direction:'debit',balance:'9007199254740991.0002'},
  ];
  assert.equal(checkRunningBalances(rows,'9007199254740991.0000','9007199254740991.0002'),'matched');
  assert.equal(checkRunningBalances([...rows].reverse(),'9007199254740991.0000','9007199254740991.0002'),'matched');
  assert.equal(checkRunningBalances(rows.filter((_,i)=>i!==1),'9007199254740991.0000','9007199254740991.0002'),'mismatch');
  assert.equal(checkRunningBalances(rows,null,'9007199254740991.0003'),'mismatch');
  assert.equal(checkRunningBalances([{amount:'1.00',direction:'debit',balance:null}],null,null),'unavailable');
});

test('net-zero omissions are not proof of completeness and invalid money is rejected',()=>{
  const rows=[{amount:'10.00',direction:'credit',balance:null},{amount:'10.00',direction:'debit',balance:null}];
  assert.equal(checkRunningBalances(rows,'100','100'),'matched');
  assert.equal(checkRunningBalances([],'100','100'),'matched');
  assert.throws(()=>checkRunningBalances([{amount:'0.00001',direction:'credit',balance:null}],null,null),{message:'invalid_statement_balance'});
});

test('printed B/F on the oldest page and exact endpoints across both orientations',async()=>{
 const {resolveStatementBalanceEvidence:resolve}=await import('../lib/processing/statement-completeness.mjs');
 const rows=[
  {page:1,date:'2026-01-01',amount:'0.0001',direction:'credit',balance:'100.0001'},
  {page:2,date:'2026-02-01',amount:'0.0002',direction:'debit',balance:'99.9999'},
 ];
 assert.deepEqual(resolve(rows,null,'99.9999',[{page:1,value:'100'},{page:2,value:'100.0001'}]),{opening:'100.0000',openingCheck:'matched',closingCheck:'matched',netChangeCheck:'matched'});
 const reverse=rows.slice().reverse().map((r,i)=>({...r,page:i+1}));
 assert.equal(resolve(reverse,null,'99.9999',[{page:1,value:'100.0001'},{page:2,value:'100'}]).opening,'100.0000');
 assert.equal(resolve(rows,null,'99.9999',[{page:2,value:'100'}]).opening,null,'intermediate B/F never becomes whole-period opening');
 assert.equal(resolve(rows,null,'99.9999',[]).closingCheck,'matched','lone printed label reconciles to recorded ledger');
 assert.equal(resolve(rows,null,'99.9998',[]).closingCheck,'mismatch');
 assert.equal(resolve(rows,null,null,[{page:1,value:'99.99'}]).opening,null,'contradicting B/F never silently replaces ledger evidence');
 assert.equal(resolve(rows.map(r=>({...r,balance:null})),null,null,[{page:1,value:'0'}]).opening,'0.0000','zero B/F remains a source value');
 assert.equal(resolve(rows.map(r=>({...r,balance:null})),null,null,[{page:1,value:'0'}]).openingCheck,'unverifiable');
 const broken=[rows[0],{...rows[1],balance:'95.9999'}];
 assert.equal(resolve(broken,null,'95.9999',[]).closingCheck,'mismatch');
 const sameDate=rows.map(r=>({...r,date:'2026-01-01',balance:null}));
 assert.equal(resolve(sameDate,null,null,[{page:1,value:'0'}]).opening,null,'ambiguous boundary order is not guessed');
});
