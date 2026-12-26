// Synthetic SSR boundary: retained native column context and collapsed disclosure.
const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,mocks={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>mocks[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports}
const universalParser=compile('lib/universal-narration-parser.ts');
const meaning=compile('lib/transaction-meaning.ts',{'./transaction-intelligence.mjs':require('../lib/transaction-intelligence.mjs'),'./universal-narration-parser.ts':universalParser});
assert.equal(meaning.transactionMeaning({merchant_raw:'13100300038634 Int:877.00 and TAX:0.00',direction:'credit'}).conflict,false);
assert.equal(meaning.transactionMeaning({merchant_raw:'INT.PD',direction:'debit'}).conflict,true);
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/aNuJ sHaH',direction:'debit'}).title,'UPI payment sent to Anuj Shah');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/aNuJ sHaH',direction:'credit'}).conflict,true);
assert.equal(meaning.transactionMeaning({merchant_raw:'SCHOOL FEES PAID',direction:'debit',transaction_label:'GENERIC BILL PAYMENT'}).title,'Education fees paid');
assert.equal(meaning.transactionMeaning({merchant_raw:'SALARY CREDIT CANCELLED',direction:'credit',transaction_label:'PAYROLL RECEIVED'}).title,'Salary credit cancelled');
assert.equal(meaning.transactionMeaning({merchant_raw:'GENERIC BANK NARRATION',direction:'credit',transaction_label:'UPI PAYMENT rECEIVED'}).title,'UPI payment received');
assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/ZEPTO MARKETPLACE P/560068',direction:'debit',transaction_label:'Debit posted'}).title,'Spent on Zepto Marketplace');
assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/NETFLIX/328',direction:'debit',transaction_label:'Card purchase'}).title,'Spent on Netflix');
assert.equal(meaning.transactionMeaning({merchant_raw:'NEFT/123456789012',merchant_name:'John P',direction:'debit'}).title,'NEFT transfer sent to John P');
assert.equal(meaning.transactionMeaning({merchant_raw:'UNKNOWN 23456',direction:'debit',transaction_label:'Debit out'}).title,'Bank debit');
assert.equal(meaning.transactionMeaning({merchant_raw:'ACH/123456789012/SERVICE CORP',direction:'debit'}).title,'ACH transfer sent to Service Corp');
assert.equal(meaning.transactionMeaning({merchant_raw:'ACH CREDIT SALARY',direction:'credit',payment_rail:'ach'}).title,'Payroll received');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/UTILITY BILL',direction:'debit',payment_rail:'upi',transaction_label:'Utility bill paid'}).title,'Utility bill paid');
assert.equal(meaning.transactionMeaning({merchant_raw:'LOAN REPAYMENT',direction:'debit',payment_rail:'neft'}).title,'Loan repayment');
assert.equal(meaning.transactionMeaning({merchant_raw:'NEFT TRANSFER',direction:'debit'}).title,'NEFT transfer sent');

assert.equal(meaning.transactionMeaning({merchant_raw:'WIRE/123456789012/CLIENT LTD',direction:'credit'}).title,'WIRE transfer received from Client Ltd');
assert.equal(meaning.transactionMeaning({merchant_raw:'CARD PURCHASE/FOO MARKET/1010',direction:'debit'}).title,'Spent on Foo Market');
assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/ZEPTO MARKETPLACE P/560068',merchant_name:'Corrected Store',merchant_name_source:'manual',direction:'debit'}).title,'Spent on Corrected Store');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',manual_description:'Monthly groceries',direction:'debit'}).title,'Monthly groceries');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',description:'UPI/123456789012/DR/SHOP',direction:'debit'}).title,meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',direction:'debit'}).title);
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',description:'Historical text',direction:'debit'}).title,meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',direction:'debit'}).title);
const Table=compile('app/(app)/transactions/TransactionTable.tsx',{
 './StatementReview.module.css':{default:{layout:'source-layout',instructions:'instructions',bulkCategory:'bulk-category'}},
 './actions':{bulkMarkReviewedAction:async()=>({ok:true,updatedCount:0,failedCount:0,skippedCount:0,message:''}),bulkApplyCategoryAction:async()=>({ok:true,updatedCount:0,failedCount:0,skippedCount:0,message:''})},
 '@/lib/motion':{SPRING_MICRO:{type:'spring',visualDuration:0.24,bounce:0}},
 '@/lib/statement-evidence':compile('lib/statement-evidence.ts'),
 '@/lib/abort-signal':compile('lib/abort-signal.ts'),
 'next/navigation':{useRouter:()=>({refresh:()=>{},push:()=>{},replace:()=>{}})},
 '@/lib/transaction-meaning':meaning,
 '@/lib/universal-narration-parser':universalParser,
 '@/app/components/CrossAccountTransferBanner':{default:()=>null},
 '@/lib/extraction-evidence':{financialFaultLabel:()=>null,reviewFieldLabel:x=>x},'@/lib/balance-deltas':{balanceDeltas:()=>new Map()},
 '@/app/components/FilterPanel':{default:({children})=>children},'@/app/components/TableFrame':{default:({children})=>children},
 '@/lib/transaction-identity':Object.fromEntries(['directionLabel','extractionConfidenceLabel','identityRole','merchantQualityLabel','railLabel','typeLabel'].map(key=>[key,x=>x||'Unknown'])),
 '@/lib/display-date':{formatDate:x=>x},'../../components/ConfirmAction':{default:()=>null},'../../components/TransactionAccounting':{default:()=>React.createElement('details',null,React.createElement('summary',null,'Match or split'))},'../../components/SourceReview':{default:({selection})=>React.createElement('aside',{'data-selected':selection.transactionId},'Source evidence')},'@/lib/decimal-format':{formatCurrencyDecimal:x=>x,formatTransactionDecimal:x=>x},
}).default;
const row={extraction_evidence:{column_resolution:{inferred_fields:['date','balance']}},review_required:false,id:'synthetic',transaction_date:'2026-10-13',value_date:'2026-10-14',merchant_name:'Synthetic payee',merchant_raw:'SYNTHETIC'+ 'X'.repeat(240),amount:'25.00',currency:'INR',direction:'credit',transaction_label:'Synthetic credit',category_review_required:true,category_rationale:'Synthetic review reason',merchant_name_incomplete:true};
for(const readOnly of [false,true]){
 const html=renderToStaticMarkup(React.createElement(Table,{initialRows:[row],hideFilters:true,readOnly}));
 const headers=[...html.matchAll(/<th id="([^"]+)" scope="col"/g)].map(x=>x[1]);
 const cells=[...html.matchAll(/<td headers="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(headers.length,readOnly?7:8);assert.deepEqual(cells,headers);
 assert.match(html,/>Action<\/th>/);assert.match(html,/>Transaction type<\/th>/);assert.match(html,/>Credit posted<\/strong>/);assert(!html.includes('>Actions</th>'));
 assert.match(html,/class="ledger-narration-disclosure"><summary title="Original bank narration/);
 assert.match(html,/<details class="bank-narration transaction-review-details">/);
 assert.match(html,/Inferred columns<\/b>date, running balance/);
 assert.match(html,/Check payee name/);assert.match(html,/Synthetic review reason/);
 assert.equal(html.includes('type="checkbox"'),!readOnly);assert.equal(html.includes('View only'),readOnly);assert.equal(html.includes('Edit description'),!readOnly);
}
const detail=renderToStaticMarkup(React.createElement(Table,{initialRows:[row,{...row,id:'synthetic-two'}],documentId:'synthetic-document'}));
assert(detail.includes('<table'));
assert(!detail.includes('Inspect evidence'));
const empty=renderToStaticMarkup(React.createElement(Table,{initialRows:[],hideFilters:true}));assert(!empty.includes('<table'));assert.match(empty,/No matching transactions/);
console.log('PASS synthetic ledger column associations, Action header, keyboard narration access, collapsed details, read-only and empty markup');

assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/PAY*Swiggy/BANGALORE',direction:'debit'}).title,'Spent on Swiggy');
assert.equal(meaning.transactionMeaning({merchant_raw:'123456789012:Int.Pd:01-11-2025 to 31-01-2026',direction:'credit'}).title,'Savings interest credited');
assert.match(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/08:31:43/UPI/poweraccess.paytm3@',direction:'credit'}).title,/Poweraccess\)/);

assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/FOO MARKET/101',direction:'debit',category_source:'ai',transaction_label:'Grocery purchase'}).title,'Grocery Purchase');
assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/FOO MARKET/101',direction:'debit',category_source:'ai',transaction_label:'Grocery purchase',manual_description:'My groceries'}).title,'My groceries');
assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/FOO MARKET/101',direction:'debit',category_source:'ai',transaction_label:'Card purchase',merchant_name:'Corrected Store',merchant_name_source:'manual'}).title,'Spent on Corrected Store');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',direction:'credit',category_source:'ai',transaction_label:'Grocery purchase'}).conflict,true);

assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',direction:'debit',category_source:'ai',transaction_label:'Grocery purchase'}).title,'Grocery Purchase');
assert.equal(meaning.transactionMeaning({merchant_raw:'SCHOOL FEES PAID',direction:'debit',transaction_label:'Generic bill payment'}).title,'Education fees paid');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SHOP',direction:'credit',category_source:'ai',transaction_label:'Grocery purchase'}).conflict,true);

// Full-conversation Gemini examples: pipeline labels survive the shared display
// formatter; source-only fallbacks do not expose posting identifiers.
const nameCases=[
 ['PRCR/BOOKMYSHOW/1234567890','debit',null,'Spent on BookMyShow'],
 ['PRCR/BOOKMYSHOW/1234567890','debit','BookMyShow','BookMyShow'],
 ['PRCR/PAY*Swiggy/BANGALORE','debit','Swiggy','Swiggy'],
 ['SMS Charges for NOV 25','debit',null,'SMS alert charges'],
 ['DCARDFEE/7289/MAY25 to APR26','debit',null,'Debit card fee'],
 ['MINBALCHG','debit',null,'Minimum balance charge'],
 ['CHQRTNCHG','debit',null,'Cheque return charge'],
 ['AMCFEE2026','debit',null,'Maintenance fee'],
 ['FOREXMRKUP','debit',null,'Foreign exchange markup'],
 ['CRA/123456789012/20-09-2025','debit',null,'Possible bank adjustment'],
 ['UPI/123456789012/20:49:08/UPI/jpsl.jp123456789012','debit',null,'UPI payment sent (JPSL)'],
 ['NACH-CAMS-MF-SIP','debit','CAMS Mutual Fund SIP','CAMS Mutual Fund SIP'],
 ['POS RZP*ZOMATO','debit',null,'Zomato'],
 ['UNKNOWN 123456789012','debit','Transaction needs review','Bank debit'],
 ['UNKNOWN 123456789012','credit','Transaction needs review','Bank credit'],
 ['SERVICE/7289/20-09-2025/08:31:43','debit',null,'Service'],
 ['UPI/123456789012/08:31:43/UPI/syntheticaccess.paytm3@','credit','UPI payment received (Syntheticaccess; handle)','UPI Payment Received (Syntheticaccess)'],
];
for(const [merchant_raw,direction,transaction_label,expected] of nameCases){
 const row={merchant_raw,direction,transaction_label,...(transaction_label?{category_source:'ai'}:{})};
 const presented=meaning.transactionMeaning(row);
 assert.equal(presented.title,expected,merchant_raw);
 assert.equal(row.merchant_raw,merchant_raw);
 assert(!/\d{4,}|;\s*handle|Transaction needs review/i.test(presented.title));
}
assert.equal(meaning.transactionDisplayName('bOoKmYsHoW'),'BookMyShow');
assert.equal(meaning.transactionDisplayName('cReD'),'CRED');
assert.equal(meaning.transactionMeaning({merchant_raw:'OTHER BANK DATA',direction:'debit',category_source:'ai',transaction_label:'Fake reference A12345678'}).title,'Other bank data');
assert.equal(meaning.transactionMeaning({merchant_raw:'PRCR/BOOKMYSHOW/1234567890',direction:'debit',category_source:'ai',transaction_label:'BookMyShow',manual_description:'My own description'}).title,'My own description');
assert(fs.readFileSync('app/api/ca/review/route.ts','utf8').includes('direction,category_id,category_source,review_required'));
console.log('PASS Gemini naming examples, acronym and brand case, safe fallback, unverified handle hint, manual label preservation and CA review provenance');

assert.equal(meaning.transactionMeaning({merchant_raw:'POS SYNTHETIC OPENAI',direction:'debit',category_source:'ai',transaction_label:'OpenAI subscription'}).title,'OpenAI Subscription');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/jpsl.jp123456789012',direction:'debit'}).title,'UPI payment sent');

assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/DR/SYNTHETIC PERSON',direction:'debit',transaction_label:'Transfer sent'}).title,'UPI payment sent to Synthetic Person');
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/CR/SYNTHETIC PERSON',direction:'credit',transaction_label:'Transfer received'}).title,'UPI payment received from Synthetic Person');

// Full, truncated and timestamp-prefixed VPAs; people and explicit memos are
// displayed without posting identifiers or guessing a legal merchant name.
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/21:55:27/UPI/zeptoonline@ybl/UPI',direction:'debit'}).title,'UPI payment sent to Zepto');
assert.match(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/08:31:43/UPI/poweraccess.paytm3@',direction:'credit'}).title,/UPI payment received \(Poweraccess\)/);
assert.match(meaning.transactionMeaning({merchant_raw:'UPI/DR/123456789012/SYNTHETIC PERSON/HDFC/person@okaxis/Oct Rent',direction:'debit',category_source:'ai',transaction_label:'Rent payment'}).title,/Rent Payment \(Synthetic Person\)/);
assert.equal(meaning.transactionMeaning({merchant_raw:'UPI/123456789012/UPI/9876543210@ybl/UPI',direction:'credit'}).title,'UPI payment received');

const recurring=[
 {id:'a',merchant_raw:'UPI/123456789012/DR/Synthetic Person/person@okaxis/UPI',direction:'debit',currency:'INR',amount:'2500.0000',transaction_date:'2026-09-02',category_id:'category',category_source:'manual',category_review_required:false},
 {id:'b',merchant_raw:'UPI/123456789013/DR/Synthetic Person/person@okaxis/UPI',direction:'debit',currency:'INR',amount:'2500',transaction_date:'2026-10-02',category_id:null,category_source:null,category_review_required:true},
 {id:'c',merchant_raw:'UPI/123456789014/DR/Synthetic Person/person@other/UPI',direction:'debit',currency:'INR',amount:'2500',transaction_date:'2026-10-02',category_id:null,category_source:null,category_review_required:true},
 {id:'d',merchant_raw:'UPI/123456789015/DR/Synthetic Person/person@okaxis/Oct Rent',direction:'debit',currency:'INR',amount:'2500',transaction_date:'2026-10-02',category_id:null,category_source:null,category_review_required:true}
];
const samePayee=meaning.upiReviewHints(recurring);
assert.deepEqual(samePayee.get('a'),{otherIds:['b'],recurring:true});
assert.equal(samePayee.has('c'),false);assert.equal(samePayee.has('d'),false);
assert.doesNotMatch(JSON.stringify([...samePayee]),/@/);

for(const raw of ['UPI/DR/123456789012/ACME STORES/acme@okaxis/CR','BHIM/CR/123456789012/SYNTHETIC PERSON/person@okaxis/April Rent','UPI:CR:123456789012:21:55:27:SYNTHETIC PERSON:person@okaxis']){
  assert.equal(meaning.transactionMeaning({merchant_raw:raw,direction:'debit'}).conflict,true,raw);
}
assert.equal(meaning.transactionMeaning({merchant_raw:'BHIM/CR/123456789012/SYNTHETIC PERSON/person@okaxis/April Rent',direction:'credit'}).conflict,false);
const distinctPurposes=meaning.upiReviewHints([
  {...recurring[0],merchant_raw:'UPI/DR/123456789012/SYNTHETIC PERSON/April Rent/person@okaxis'},
  {...recurring[1],merchant_raw:'UPI/DR/123456789012/SYNTHETIC PERSON/Groceries/person@okaxis'}
]);
assert.equal(distinctPurposes.size,0);

// Persisted contextual titles are rendered directly, without UPI/raw-token template replacement.
const model='@cf/google/gemma-4-26b-a4b-it';
const aiContext={merchant_raw:'UPI/123456789012/DR/zerodhabrokingsignu@ybl/UPI',direction:'credit',transaction_label:'Zerodha Broking',semantic_model:model};
assert.equal(meaning.transactionMeaning(aiContext).title,'Zerodha Broking');
assert.equal(meaning.transactionMeaning(aiContext).conflict,false);
assert.equal(meaning.transactionMeaning({...aiContext,manual_description:'My own title'}).title,'My own title');
assert.equal(meaning.transactionMeaning({...aiContext,transaction_label:'Investment Received',category_source:null}).title,'Investment Received');

assert.equal(meaning.transactionMeaning({...aiContext,transaction_label:'Grocery Purchase',semantic_counterparty:'Seven Eleven'}).suggestedCounterparty,'Seven Eleven');
