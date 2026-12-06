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
  const full='NACH auto-debit for a home loan EMI paid to the lender from the savings account';
  assert.equal(safeSemanticTitle(full),null,'short-title boundary stays 72');
  assert.equal(safeSemanticTitle(full,200),full,'full-context descriptions allowed up to 200');
  assert.equal(safeSemanticTitle('x'.repeat(201),200),null);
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

test('UPI parsing recovers public merchant names and actual memos without sending full VPAs, references or personal names from memo rows',async()=>{
  const {parseUpiNarration}=await import('../lib/transaction-intelligence.mjs');
  const {deduplicateForEnrichment}=await import('../lib/semantic-enrichment.mjs');
  const rows=[
    {direction:'debit',rawNarration:'UPI/123456789012/21:55:27/UPI/zeptoonline@ybl/UPI'},
    {direction:'debit',rawNarration:'UPI/123456789013/09:15:12/UPI/zeptoonline@ybl/UPI'},
    {direction:'debit',rawNarration:'UPI/DR/123456789014/SYNTHETIC PERSON/HDFC/person@okaxis/Oct Rent'},
    {direction:'debit',rawNarration:'UPI/DR/123456789015/COLLEGE/fees@sbi/Semester 4 Fees'},
    {direction:'credit',rawNarration:'UPI/123456789016/08:31:43/UPI/poweraccess.paytm3@'},
    {direction:'debit',rawNarration:'UPI/DR/123456789017/ACME MARKETPLACE/acmeprivate@ybl'},
    {direction:'debit',rawNarration:'UPI/DR/123456789018/UPI/9876543210@ybl/UPI'},
    {direction:'debit',rawNarration:'UPI/CR/123456789019/UPI/zeptoonline@ybl/UPI'},
    {direction:'debit',rawNarration:'U\nPI/123456789020/UPI/airtelprepaid@ybl/UPI'},
    {direction:'credit',rawNarration:'UPI/CR/123456789021/UPI/zeptoonline@ybl/REFUND'},
  ];
  const groups=deduplicateForEnrichment(rows);
  assert.deepEqual(groups.map(g=>g.rows.map(r=>r.index)),[[0,1],[2],[3],[5],[8],[9]]);
  assert.equal(groups[0].narration,'UPI merchant: Zepto');
  assert.equal(groups[1].narration,'UPI explicit memo: Rent');
  assert.equal(groups[2].narration,'UPI explicit memo: Education fees');
  assert.equal(groups[1].cacheAllowed,false);
  assert.equal(groups[4].narration,'UPI merchant: Airtel');
  assert.doesNotMatch(JSON.stringify(groups.map(g=>g.narration)),/@|\d{5,}|SYNTHETIC PERSON|person|acmeprivate|poweraccess|zeptoonline/i);
  assert.equal(parseUpiNarration(rows[4].rawNarration).handleHint,'poweraccess');
  assert.equal(parseUpiNarration(rows[6].rawNarration).handleHint,null);
});

test('mixed and opposite direction markers are ineligible for semantic enrichment, but pre-handle memos are eligible',async()=>{
  const {deduplicateForEnrichment}=await import('../lib/semantic-enrichment.mjs');
  const groups=deduplicateForEnrichment([
    {direction:'debit',rawNarration:'UPI/123456789012/DR/ACME STORES/acme@okaxis/CR'},
    {direction:'debit',rawNarration:'UPI:CR:123456789012:SYNTHETIC PERSON:person@okaxis'},
    {direction:'debit',rawNarration:'BHIM/CR/123456789012/SYNTHETIC PERSON/person@okaxis/April Rent'},
    {direction:'debit',rawNarration:'UPI/DR/123456789012/SYNTHETIC PERSON/April Rent/person@okaxis'},
    {direction:'debit',rawNarration:'UPI/DR/123456789012/SYNTHETIC PERSON/Groceries/person@okaxis'},
  ]);
  assert.deepEqual(groups.map(g=>g.narration),['UPI explicit memo: Rent','UPI explicit memo: Groceries']);
});

test('validateSemanticObject preserves dual-lens personal and CA fields and rejects unsafe tokens',async()=>{
  const {validateSemanticObject}=await import('../lib/semantic-enrichment.mjs');
  const valid=validateSemanticObject({
    clean_description:'Zomato Media · Food Delivery (UPI)',
    merchant_name:'Zomato Media Pvt Ltd',
    category_slug:'food-and-dining',
    payment_rail:'UPI',
    purpose_context:'Food Delivery Order',
    transaction_intent:'Merchant Purchase',
    confidence:0.96,
    needs_review:false,
    review_reason:null,
    personal:{cashflow_type:'expense',subcategory:'Food Delivery',is_subscription:false},
    ca:{voucher_type:'Payment',tally_primary_group:'Capital Account',suggested_ledger:'Proprietor Drawings',compliance_tags:['personal_drawings_risk']},
  },{direction:'debit'},0,'@cf/google/gemma-4-26b-a4b-it');
  assert.ok(valid);
  assert.equal(valid.paymentRail,'UPI');
  assert.equal(valid.purposeContext,'Food Delivery Order');
  assert.equal(valid.transactionIntent,'Merchant Purchase');
  assert.deepEqual(valid.personal,{cashflowType:'expense',subcategory:'Food Delivery',isSubscription:false});
  assert.deepEqual(valid.ca,{voucherType:'Payment',tallyPrimaryGroup:'Capital Account',suggestedLedger:'Proprietor Drawings',complianceTags:['personal_drawings_risk']});

  const sanitized=validateSemanticObject({
    clean_description:'UPI Transfer to Amit Patel',
    merchant_name:'Amit Patel',
    category_slug:null,
    payment_rail:'UPI',
    purpose_context:'amit@okicici 429810492811',
    transaction_intent:'P2P Transfer',
    confidence:0.75,
    needs_review:true,
    review_reason:'Unannotated P2P transfer',
    personal:{cashflow_type:'invalid_type',subcategory:'123456789012',is_subscription:'yes'},
    ca:{voucher_type:'Journal',tally_primary_group:'Suspense',suggested_ledger:'Suspense A/c',compliance_tags:['ok_tag','bad@tag']},
  },{direction:'debit'},0,'@cf/google/gemma-4-26b-a4b-it');
  assert.ok(sanitized);
  assert.equal(sanitized.isP2p,true);
  assert.equal(sanitized.category,'Transfers');
  assert.equal(sanitized.purposeContext,null);
  assert.deepEqual(sanitized.personal,{cashflowType:null,subcategory:null,isSubscription:null});
  assert.deepEqual(sanitized.ca,{voucherType:null,tallyPrimaryGroup:'Suspense',suggestedLedger:'Suspense A/c',complianceTags:['ok_tag']});
});

test('fuzzy category resolution and slash normalization prevent silent row drops',async()=>{
  const {categoryNameFromSlug,safeSemanticTitle,validateSemanticObject}=await import('../lib/semantic-enrichment.mjs');
  assert.equal(categoryNameFromSlug('Food & Dining'),'Food & Dining');
  assert.equal(categoryNameFromSlug('food_dining'),'Food & Dining');
  assert.equal(categoryNameFromSlug('software-saas'),'Software & SaaS');
  assert.equal(categoryNameFromSlug('taxes-govt'),'Taxes & Government');
  assert.equal(safeSemanticTitle('Statutory Tax Payment (ITNS 280 / Advance Tax)',200),'Statutory Tax Payment (ITNS 280 · Advance Tax)');

  const mismatch=validateSemanticObject({
    clean_description:'Refund / Reversal from Merchant',
    merchant_name:'Acme Store',
    category_slug:'food_dining',
    payment_rail:'UPI',
    purpose_context:null,
    transaction_intent:'Refund / Reversal',
    confidence:0.9,
    needs_review:false,
    review_reason:null,
  },{direction:'credit'},0,'@cf/google/gemma-4-26b-a4b-it');
  assert.ok(mismatch);
  assert.equal(mismatch.title,'Refund · Reversal from Merchant');
  assert.equal(mismatch.category,null);
  assert.equal(mismatch.needsReview,true);

  const normalized=validateSemanticObject({
    clean_description:'UPI PAYMENT TO ZOMATO MEDIA',
    merchant_name:'ZOMATO MEDIA PVT. LTD.',
    category_slug:'food-and-dining',
    payment_rail:'UPI',
    purpose_context:'Food Delivery',
    transaction_intent:'Merchant Purchase',
    confidence:0.95,
    needs_review:false,
    review_reason:null,
  },{direction:'debit'},0,'@cf/openai/gpt-oss-120b');
  assert.ok(normalized);
  assert.equal(normalized.title,'UPI Payment To Zomato Media');
  assert.equal(normalized.counterparty,'Zomato Media');
});
