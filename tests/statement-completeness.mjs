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

test('endpoint checks use exact ledger anchors in either order without inventing missing labels',async()=>{
  const {reconcileStatementEndpoints}=await import('../lib/processing/statement-completeness.mjs');
  const rows=[
    {date:'2026-11-01',direction:'credit',amount:'10.0001',balance:'100.0001',currency:'CLF'},
    {date:'2026-11-02',direction:'debit',amount:'1.0001',balance:'99.0000',currency:'CLF'},
  ];
  const expected={openingCheck:'unavailable',closingCheck:'matched',netChangeCheck:'unavailable'};
  assert.deepEqual(reconcileStatementEndpoints(rows,null,'99','CLF'),expected);
  assert.deepEqual(reconcileStatementEndpoints([...rows].reverse(),null,'99','CLF'),expected);
  assert.equal(reconcileStatementEndpoints(rows,'90','99.0001','CLF').closingCheck,'mismatch');
  assert.equal(reconcileStatementEndpoints([{...rows[0],balance:'100.0002'},rows[1]],null,'99','CLF').closingCheck,'mismatch');
  assert.equal(reconcileStatementEndpoints(rows,null,'99','XXX').closingCheck,'unverifiable');
  assert.equal(reconcileStatementEndpoints([rows[0],{...rows[1],currency:'USD'}],null,'99','CLF').closingCheck,'unverifiable');
  assert.equal(reconcileStatementEndpoints([rows[1]],null,'99','CLF').closingCheck,'unverifiable');
  assert.equal(reconcileStatementEndpoints([{date:'2026-11-01',amount:'0.0001',direction:'credit',balance:'0.0001',currency:'CLF'},{date:'2026-11-02',amount:'0.0001',direction:'debit',balance:'0.0000',currency:'CLF'}],'0','0.0000','CLF').openingCheck,'matched');
});

test('same-date candidate orders must agree with source endpoints before combining B/F evidence',async()=>{
  const {resolveBroughtForwardOpening,reconcileStatementEndpoints}=await import('../lib/processing/statement-completeness.mjs');
  const rows=[
    {date:'2026-11-01',page:1,direction:'credit',amount:'10',balance:'110',currency:'INR'},
    {date:'2026-11-01',page:2,direction:'credit',amount:'20',balance:null,currency:'INR'},
  ];
  assert.equal(reconcileStatementEndpoints(rows,'90','120','INR').openingCheck,'mismatch');
  assert.equal(resolveBroughtForwardOpening(rows,'130','INR',[{page:1,value:'100'}]),'100.0000');
  assert.equal(resolveBroughtForwardOpening(rows,'130','INR',[{page:2,value:'100'}]),null);
  assert.equal(resolveBroughtForwardOpening(rows,null,'INR',[{page:1,value:'100'}]),null);
  assert.equal(resolveBroughtForwardOpening([...rows].reverse(),'130','INR',[{page:1,value:'100'}]),'100.0000');
  assert.equal(resolveBroughtForwardOpening([{...rows[0],balance:'10',amount:'10'}],null,'INR',[{page:1,value:'0'}]),'0.0000');
});
