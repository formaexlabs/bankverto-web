import assert from 'node:assert/strict';
import test from 'node:test';
import {merchantEvidenceForAi,validCategoryProposal,AI_CATEGORY_KINDS,safeAiTitle}
  from '../lib/transaction-intelligence.mjs';

test('merchant normalization ignores reference numbers across bank formats',()=>{
  assert.deepEqual(merchantEvidenceForAi('PRCR/ZEPTO MARKETPLACE P/560068'),
    {merchant:'ZEPTO MARKETPLACE',rail:'card'});
  assert.deepEqual(merchantEvidenceForAi('POS/ZEPTO MARKETPLACE/terminal 13445'),
    {merchant:'ZEPTO MARKETPLACE',rail:'card'});
  assert.deepEqual(merchantEvidenceForAi('UPI/412345678901/DR/ZEPTO MARKETPLACE/773'),
    {merchant:'ZEPTO MARKETPLACE',rail:'commercial_transfer'});
  assert.deepEqual(merchantEvidenceForAi('UPI/412345678901/DR/P2M/NETFLIX/773'),
    {merchant:'NETFLIX',rail:'commercial_transfer'});
  assert.deepEqual(merchantEvidenceForAi('PIX/412345678901/P2M/MERCADO SERVICES'),
    {merchant:'MERCADO SERVICES',rail:'commercial_transfer'});
  assert.deepEqual(merchantEvidenceForAi('SEPA/412345678901/BILLER/ACME SERVICES'),
    {merchant:'ACME SERVICES',rail:'commercial_transfer'});
});
test('never send ordinary personal transfers, handles or bank references to the AI',()=>{
  for(const raw of [
    'UPI/412345678901/DR/RAKESH SHARMA/773',
    'IMPS/412345678901/DR/ANUJ SHAH',
    'ACH/412345678901/JOHN SMITH',
    'PAYNOW/412345678901/JOHN SMITH',
    'UPI/412345678901/DR/rakesh@okhdfcbank',
    'PRCR/123456789012/560068',
    'PRCR/ZEPTO REFUND/560068',
    'UPI/412345678901/DR/P2M/REFUND',
    'UPI/412345678901/DR/P2M/NETFLIX FAILED',
    '',
  ]) assert.equal(merchantEvidenceForAi(raw),null,raw);
});
test('categories are a controlled enum, not model-authored accounting claims',()=>{
  assert.equal(AI_CATEGORY_KINDS['Groceries'],'expense');
  assert.equal(AI_CATEGORY_KINDS['Transfers'],'transfer');
  const row={direction:'debit',merchant:'ZEPTO MARKETPLACE',
    original:'PRCR/ZEPTO MARKETPLACE P/560068'};
  assert.equal(validCategoryProposal({index:0,category:'Groceries',evidence:'ZEPTO'},row),true);
  assert.equal(validCategoryProposal({index:0,category:'Shopping',evidence:'ZEPTO'},row),true);
  assert.equal(validCategoryProposal({index:0,category:'Income',evidence:'ZEPTO'},row),false);
  assert.equal(validCategoryProposal({index:0,category:'Loans',evidence:'ZEPTO'},row),false);
  assert.equal(validCategoryProposal({index:0,category:'Groceries',evidence:'made up'},row),false);
  assert.equal(validCategoryProposal({index:0,category:'Groceries',evidence:'PRCR'},row),false);
  assert.equal(validCategoryProposal({index:0,category:'Transfers',evidence:'ZEPTO'},row),false);
  assert.equal(validCategoryProposal({index:0,category:'Groceries',evidence:'560068'},row),false);
});
test('refunds and income require explicit economic evidence even when amount direction is compatible',()=>{
  const row={direction:'credit',merchant:'ANY MERCHANT',original:'POS/ANY MERCHANT/101'};
  assert.equal(validCategoryProposal({index:0,category:'Income',evidence:'ANY MERCHANT'},row),false);
  assert.equal(validCategoryProposal({index:0,category:'Refunds & Reversals',evidence:'ANY MERCHANT'},row),false);
  const refund={direction:'credit',merchant:'RETAIL REFUND',original:'POS/RETAIL REFUND/101'};
  assert.equal(validCategoryProposal({index:0,category:'Refunds & Reversals',evidence:'RETAIL REFUND'},refund),true);
});

test('payment gateway prefixes are removed from commercial evidence without exposing source identifiers',()=>{
  const raw='PRCR/PAY*Swiggy/BANGALORE';
  assert.deepEqual(merchantEvidenceForAi(raw),{merchant:'Swiggy',rail:'card'});
  assert.equal(validCategoryProposal({index:0,category:'Food & Dining',evidence:'Swiggy'},{direction:'debit',merchant:'Swiggy',original:raw}),true);
});

test('explicit bank events can be categorized with no account or reference disclosure',()=>{
  const original='123456789012:Int.Pd:01-11-2025';
  const row={...merchantEvidenceForAi(original),original,direction:'credit'};
  assert.deepEqual(merchantEvidenceForAi(original),{merchant:'Int.Pd',rail:'bank_event'});
  assert.equal(validCategoryProposal({index:0,category:'Interest Income',evidence:'Int.Pd'},row),true);
  assert.equal(validCategoryProposal({index:0,category:'Salary & Payroll',evidence:'Int.Pd'},row),false);
});

test('only explicit refund context is forwarded without private identifiers',()=>{
  assert.equal(merchantEvidenceForAi('UPI/412345678901/DR/P2M/REFUND'),null);
  assert.deepEqual(merchantEvidenceForAi('REFUND RECEIVED 412345678901'),{merchant:'REFUND',rail:'bank_event'});
});

test('explicit purpose phrases broaden minimized evidence without forwarding identifiers',()=>{
  const cases=[
    ['RENT PAYMENT REF: 123456789012','RENT PAYMENT','Housing'],
    ['ELECTRICITY BILL PAID 123456789012','ELECTRICITY BILL PAID','Utilities'],
    ['TUITION FEES PAID 123456789012','TUITION FEES PAID','Education'],
    ['PHARMACY PURCHASE 123456789012','PHARMACY PURCHASE','Healthcare'],
    ['FOOD DELIVERY PAYMENT 123456789012','FOOD DELIVERY PAYMENT','Food & Dining'],
    ['SOFTWARE SUBSCRIPTION RENEWAL 123456789012','SOFTWARE SUBSCRIPTION RENEWAL','Software & SaaS'],
  ];
  for(const [original,merchant,category] of cases){
    const recognized=merchantEvidenceForAi(original);
    assert.deepEqual(recognized,{merchant,rail:'bank_event'});
    assert.equal(validCategoryProposal({index:0,category,evidence:merchant},{...recognized,original,direction:'debit'}),true);
  }
  assert.equal(merchantEvidenceForAi('UPI/123456789012/DR/PRIVATE PERSON'),null);
});

test('expanded titles support explicit purposes without introducing identifiers',()=>{
  assert.equal(safeAiTitle('Electricity bill paid','ELECTRICITY BILL PAID'),'Electricity bill paid');
  assert.equal(safeAiTitle('Tuition fees paid','TUITION FEES PAID'),'Tuition fees paid');
  assert.equal(safeAiTitle('Pharmacy purchase 123456','PHARMACY PURCHASE'),null);
  assert.equal(safeAiTitle('Payment to Unknown Person','RENT PAYMENT'),null);
});

test('standard merchant-only path can use a recognized public VPA brand without exposing the address',()=>{
  const raw='UPI/123456789012/21:55:27/UPI/zeptoonline@ybl/UPI';
  const merchant=merchantEvidenceForAi(raw);
  assert.deepEqual(merchant,{merchant:'Zepto',rail:'commercial_transfer'});
  assert.equal(validCategoryProposal({index:0,category:'Groceries',evidence:'Zepto'},{...merchant,original:raw,direction:'debit'}),true);
  assert.equal(merchantEvidenceForAi('UPI/123456789012/UPI/privatehandle@ybl/UPI'),null);
});

test('UPI direction markers and pre-handle economic evidence share the same structural parser',async()=>{
  const {parseUpiNarration,hasGenuineDirectionConflict,upiReviewIdentity}=await import('../lib/transaction-intelligence.mjs');
  const mixed='UPI/123456789012/DR/ACME STORES/acme@okaxis/CR';
  assert.equal(hasGenuineDirectionConflict(mixed,'debit'),true);
  assert.equal(hasGenuineDirectionConflict(mixed,'credit'),true);
  assert.equal(merchantEvidenceForAi(mixed),null);
  assert.equal(validCategoryProposal({index:0,category:'Groceries',evidence:'ACME STORES'},{direction:'debit',merchant:'ACME STORES',original:mixed}),false);
  const colon='UPI:CR:123456789012:21:55:27:SYNTHETIC PERSON:person@okaxis';
  assert.equal(hasGenuineDirectionConflict(colon,'debit'),true);
  assert.equal(hasGenuineDirectionConflict(colon,'credit'),false);
  assert.equal(parseUpiNarration(colon).payee,'SYNTHETIC PERSON');
  assert.equal(upiReviewIdentity(colon,'credit'),'person@okaxis');
  assert.equal(parseUpiNarration('UPI/DR/123456789012/SYNTHETIC PERSON/April Rent/person@okaxis').purpose.input,'Rent');
  assert.equal(parseUpiNarration('UPI/DR/123456789012/SYNTHETIC PERSON/Groceries/person@okaxis').purpose.input,'Groceries');
  assert.equal(upiReviewIdentity('UPI/DR/123456789012/SYNTHETIC PERSON/Other Service/person@okaxis','debit'),null);
});
