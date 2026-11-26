// Synthetic SSR boundary: retained native column context and collapsed disclosure.
const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,mocks={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>mocks[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports}
const meaning=compile('lib/transaction-meaning.ts',{'./transaction-intelligence.mjs':require('../lib/transaction-intelligence.mjs')});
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
const Table=compile('app/transactions/TransactionTable.tsx',{
 '@/lib/statement-evidence':compile('lib/statement-evidence.ts'),
 '@/lib/transaction-meaning':meaning,
 '@/lib/extraction-evidence':{financialFaultLabel:()=>null,reviewFieldLabel:x=>x},'@/lib/balance-deltas':{balanceDeltas:()=>new Map()},
 '@/app/components/FilterPanel':{default:({children})=>children},'@/app/components/TableFrame':{default:({children})=>children},
 '@/lib/transaction-identity':Object.fromEntries(['directionLabel','extractionConfidenceLabel','identityRole','merchantQualityLabel','railLabel','typeLabel'].map(key=>[key,x=>x||'Unknown'])),
 '@/lib/display-date':{formatDate:x=>x},'../components/ConfirmAction':{default:()=>null},'../components/TransactionAccounting':{default:()=>React.createElement('details',null,React.createElement('summary',null,'Match or split'))},'../components/SourceReview':{default:()=>null},'@/lib/decimal-format':{formatCurrencyDecimal:x=>x,formatTransactionDecimal:x=>x},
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

const upi=(merchant_raw,direction='debit',extra={})=>meaning.transactionMeaning({merchant_raw,direction,...extra}).title;
assert.equal(upi('UPI/123456789012/21:55:27/UPI/zeptoonline@ybl/UPI'),'UPI payment sent (Zepto)');
assert.equal(upi('UPI/123456789012/21:55:27/UPI/test.person@okaxis/UPI','credit'),'UPI payment received (Test Person)');
assert.equal(upi('UPI/DR/123456789012/TEST PERSON/HDFC/testperson@okhdfc/April Rent','debit',{category_source:'ai',transaction_label:'Rent payment'}),'UPI payment sent to Test Person (Rent)');
assert.doesNotMatch(upi('UPI/123456789012/21:55:27/UPI/9988776655@ybl/UPI'),/9988776655|@/);
const fixture=(id,date,category_id=null,extra={})=>({id,transaction_date:date,merchant_raw:'UPI/123456789012/UPI/testperson@okaxis/UPI',direction:'debit',currency:'INR',amount:'2500.0000',category_id,category_review_required:category_id===null,category_source:category_id?'manual':null,...extra});
const rr=[fixture('one','2026-01-05','housing'),fixture('two','2026-02-05'),fixture('three','2026-03-05',null,{merchant_raw:'UPI/123456789014/UPI/testperson@okaxis/April Rent'}),fixture('four','2026-03-06',null,{category_source:'manual'}),fixture('five','2026-02-06',null,{merchant_raw:'UPI/123456789015/UPI/testperson@okicici/UPI'}),fixture('six','2026-02-06',null,{direction:'credit'})];
assert.deepEqual(meaning.matchingUpiCategoryRows(rr[0],rr).map(r=>r.id),['two']);
assert.deepEqual([...meaning.recurringUpiTransferHints(rr.slice(0,2))].sort(),['one','two']);
assert.equal(meaning.recurringUpiTransferHints([rr[0],{...rr[1],amount:'2500.0001'}]).size,0);
console.log('PASS source-backed UPI display, matching category eligibility and non-classifying recurring hints');
