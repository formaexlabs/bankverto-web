import assert from 'node:assert/strict';
import test from 'node:test';
import {minimizeNarrationForAi,validateClassificationProposal,safeSemanticTitle,linkStatementAdjustments} from '../lib/semantic-enrichment.mjs';
test('redacts identifiers and keeps unfamiliar payment formats',()=>{
  for(const raw of ['POS 4123XX STARBUCKS LONDON','SEPA ACME SERVICES','ACH D- BAJAJ FINANCE','PRCR/PAY*Swiggy/BANGALORE','123456789012:Int:1700.00 and TAX:0.00','UPI/123456789012/08:31:43/UPI/testperson@okaxis']){
    const clean=minimizeNarrationForAi(raw);
    assert.ok(clean,raw);
    assert.doesNotMatch(clean,/123456789012|08:31:43|testperson|@|1700\.00|PAY\*/i);
  }
});
test('allows natural multilingual titles without word list; rejects identifiers',()=>{
  for(const title of ['Monthly brokerage','SMS alert charges','Deposit interest credited','Paiement mensuel','BookMyShow tickets'])assert.equal(safeSemanticTitle(title),title);
  assert.equal(safeSemanticTitle('Account 1234567890'),null);
});
test('direction and source evidence matter, not category keyword locks',()=>{
  const row={direction:'debit',original:'ACH BAJAJ FINANCE',scrubbedNarration:'ACH BAJAJ FINANCE'};
  const c={index:0,kind:'financial_obligation',category:'Loans & EMIs',title:'Bajaj Finance EMI',counterparty:'Bajaj Finance',is_p2p:false,confidence:.9,evidence:'BAJAJ FINANCE'};
  assert.equal(validateClassificationProposal(c,row).category,'Loans & EMIs');
  assert.equal(validateClassificationProposal({...c,category:'Interest Income'},row).category,null);
  assert.equal(validateClassificationProposal({...c,is_p2p:true},row).category,null);
  assert.equal(validateClassificationProposal({...c,evidence:'invented'},row),null);
  assert.equal(validateClassificationProposal({...c,confidence:undefined},row).needsReview,true);
});
test('only unique explicit adjustments are linked using exact amounts and currency',()=>{
  const rows=[{narration:'CRA/123456789012/20-09-2025',direction:'debit',amount:'9007199254740991.1234',currency:'INR'},{narration:'UPI/123456789012/SHOP',direction:'credit',amount:'9007199254740991.1234',currency:'INR'}];
  assert.deepEqual(linkStatementAdjustments(rows).get(0),{linkedIndex:1,kind:'possible_adjustment'});
  assert.equal(linkStatementAdjustments([...rows,rows[1]]).size,0);
  assert.equal(linkStatementAdjustments([rows[0],{...rows[1],amount:'9007199254740991.1235'}]).size,0);
});
test('accepts an exact economic-kind annotation without weakening catalogue or direction checks',()=>{
  const row={direction:'debit',original:'SWIGGY',scrubbedNarration:'SWIGGY'};
  const c={index:0,kind:'merchant_purchase',title:'Swiggy',category:'Food & Dining (expense)',is_p2p:false,evidence:'SWIGGY',confidence:.9};
  assert.equal(validateClassificationProposal(c,row).category,'Food & Dining');
  assert.equal(validateClassificationProposal({...c,category:'Food & Dining (income)'},row).category,null);
  assert.equal(validateClassificationProposal({...c,category:'Unknown (expense)'},row).category,null);
  assert.equal(validateClassificationProposal(c,{...row,direction:'credit'}).category,null);
});
