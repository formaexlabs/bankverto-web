// Synthetic benchmark only. It never reads customer records or credentials from files.
// Run without arguments with configured description credentials for one live request;
// --request emits the same request body without contacting a provider;
// --evaluate <fixture.json> exercises the actual parser against a captured API response.
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createStatementWorkersAi} from '../lib/processing/workers-ai.mjs';

const cases=[
  ['debit','PRCR/PAY*SWIGGY/123456789012','Food & Dining',/swiggy|food|dining/i],
  ['debit','UPI SWIGGY INSTAMART GROCERIES 123456789012','Groceries',/instamart|grocer/i],
  ['debit','ACH D- BAJAJ FINANCE LOAN EMI','Loans & EMIs',/bajaj|emi|loan/i],
  ['credit','SAVINGS INTEREST CREDITED','Interest Income',/interest/i],
  ['debit','SMS ALERT CHARGES','Fees & Charges',/sms|alert|charge/i],
  ['debit','CRED CREDIT CARD SETTLEMENT','Credit Card Payments',/card|cred/i],
  ['debit','SEPA MONTHLY BROKERAGE','Investments',/broker|invest/i],
  ['credit','DIVIDEND RECEIPT','Dividends & Returns',/dividend/i],
  ['debit','GST TAX PAYMENT','Taxes & Government',/gst|tax/i],
  ['credit','SALARY PAYROLL','Salary & Payroll',/salary|payroll/i],
  ['debit','POS STARBUCKS LONDON','Food & Dining',/starbucks|coffee/i],
  ['debit','DIRECT DEBIT ELECTRICITY BILL','Utilities',/electric|utility/i],
  ['debit','POS PHARMACY PURCHASE','Healthcare',/pharmacy/i],
  ['debit','NETFLIX MONTHLY SUBSCRIPTION','Subscriptions',/netflix|subscription/i],
  ['credit','CARD REFUND','Refunds & Reversals',/refund/i],
  ['debit','ATM CASH WITHDRAWAL','Cash & ATM',/cash|atm|withdraw/i],
  ['credit','CASH DEPOSIT','Cash Deposits',/cash|deposit/i],
  ['debit','UPI/privatehandle@bank',null,null],
  ['credit','NEFT 123456789012',null,null],
  ['debit','CRA/123456789012/ADJ',null,/possible bank adjustment/i,true]
];
cases.push(
 ['debit','DCARDFEE/7289/MAY25 to APR26','Fees & Charges',/fee|charge/i],
 ['debit','MINBALCHG','Fees & Charges',/balance|charge|fee/i],
 ['debit','AMCFEE2026','Fees & Charges',/fee|charge/i],
 ['debit','CHQRTNCHG','Fees & Charges',/charge|fee/i],
 ['credit','13100300038634 Int:877.00 and TAX:0.00.','Interest Income',/interest/i],
 ['credit','FD INT CR LESS TDS 10%','Interest Income',/interest/i],
 ['debit','POS RZP*ZOMATO','Food & Dining',/zomato|food|dining/i],
 ['debit','TST* CHIPOTLE','Food & Dining',/chipotle|food|dining/i],
 ['debit','PP*SPOTIFY','Subscriptions',/spotify|subscription/i],
 ['debit','SEPA DIRECT DEBIT VODAFONE GMBH','Utilities',/vodafone|utility|telecom/i],
 ['debit','ACH DEBIT CHASE CARD SERV','Credit Card Payments',/card|chase/i],
 ['debit','FASTER PAYMENTS HMRC VAT','Taxes & Government',/tax|hmrc|vat/i],
 ['debit','UPI/412345678901/SYNTHETIC PERSON/synthetic98@okicici',null,null],
 ['debit','ZELLE PAYMENT TO SYNTHETIC PERSON',null,null],
 ['debit','NACH-CAMS-MF-SIP','Investments',/sip|mutual|invest/i],
 ['debit','UPI/CRED CLUB/cred@axisb','Credit Card Payments',/cred|card/i],
 ['debit','VIREMENT SEPA LOYER APPARTEMENT','Housing',/rent|loyer|housing/i],
 ['debit','LASTSCHRIFT STADTWERKE STROM','Utilities',/electric|strom|utilit/i],
 ['debit','CARGO COMISION MANTENIMIENTO','Fees & Charges',/fee|charge|comisi/i],
 ['debit','UPI/123456789012/syntheticaccess.paytm3@',null,null]
);
const selection=process.env.BANKVERTO_BENCHMARK_EDGE==='1'?cases.slice(20):cases.slice(0,20);
const rows=selection.map(([direction,rawNarration,,,possibleAdjustment])=>({direction,rawNarration,amount:null,currency:null,workspaceType:'personal',possibleAdjustment}));
const mode=process.argv[2];
let request;
const mock=mode==='--request'||mode==='--evaluate';
const provider=mock?createStatementWorkersAi({BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic'}):createStatementWorkersAi();
if(mock)globalThis.fetch=async(_url,options)=>{
  request=JSON.parse(options.body);
  const input=JSON.parse(request.messages[1].content);
  const items=input.map(row=>({clean_description:'Uncertain transfer',merchant_name:null,category_slug:null,confidence:0.5,review_reason:'Purpose is unclear from the available narration.'}));
  return Response.json(mode==='--request'?{success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({items})}}]}}:JSON.parse(readFileSync(process.argv[3],'utf8')));
};
const start=performance.now();
const proposals=await provider.classifyTransactions(rows,AbortSignal.timeout(120_000));
if(mode==='--request'){console.log(JSON.stringify(request));process.exit(0);}
const details=selection.map(([,narration,expected,pattern],index)=>{
  const p=proposals.find(x=>x.index===index);
  return {index,narration,expected,category:p?.category??null,title:p?.title??null,categoryPass:(p?.category??null)===expected,titlePass:pattern?pattern.test(p?.title??''):true};
});
console.log(JSON.stringify({mode:mock?'captured_live_response':'live',cases:selection.length,proposals:proposals.length,categoryCorrect:details.filter(d=>d.categoryPass).length,titleCorrect:details.filter(d=>d.titlePass).length,titleScored:selection.filter(c=>c[3]).length,scoredTitlesCorrect:details.filter((d,i)=>selection[i][3]&&d.titlePass).length,elapsedMs:Math.round(performance.now()-start),details},null,2));
