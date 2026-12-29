import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';

const directory=await fs.mkdtemp(path.join(os.tmpdir(),'bankverto-tally-import-'));
try{
 for(const name of ['decimal-format','transaction-filters','tally-ledgers','universal-narration-parser','transaction-meaning','accounting']){
  const source=await fs.readFile('lib/'+name+'.ts','utf8');
  const js=ts.transpileModule(source,{compilerOptions:{
   target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext
  }}).outputText.replace(/from '(\.\/[^']+?)(?:\.ts)?'/g,(_,p)=>`from '${p.endsWith('.mjs')?p:p+'.mjs'}'`);
  await fs.writeFile(path.join(directory,name+'.mjs'),js);
 }
 await fs.copyFile('lib/transaction-intelligence.mjs',path.join(directory,'transaction-intelligence.mjs'));
 const {xmlText,prepareVouchers,tallyXml,indianFinancialYearForDate,indianFinancialYearBounds,applyFinancialYearGuard,defaultIndianFyIst,truncateNarration}=await import(pathToFileURL(path.join(directory,'accounting.mjs')));
 const checked={
  transaction_date:'2026-10-12',currency:'INR',review_required:false,
  category_review_required:false,merchant_name_incomplete:false,
 };
 const rows=[
  {...checked,id:'payment-1',direction:'debit',amount:'15.75',merchant_raw:'UPI/मित्र & Sons <verified>',
   splits:[{label:'Travel',ledger_account:'Travel & Expenses',amount:'10.25'},
           {label:'Food',ledger_account:'Staff Welfare',amount:'5.50'}]},
  {...checked,id:'receipt-2',direction:'credit',amount:'9007199254740993.12',
   ledger_account:'Sales Revenue',merchant_raw:'Incoming: José & José Ltd'},
 ];
 const prepared=prepareVouchers(rows,'Main Bank Ledger');
 assert.equal(prepared.issues.length,0);
 assert.equal(prepared.vouchers.length,2);
 assert.equal(prepared.vouchers[0].type,'Payment');
 assert.equal(prepared.vouchers[1].type,'Receipt');
 const xml=tallyXml(prepared.vouchers,'मित्र & Sons');
 const repeatedXml=tallyXml(prepared.vouchers,'मित्र & Sons');
 assert.equal(repeatedXml,xml,'identical exports must preserve voucher IDs for TallyPrime re-import');
 const guidValues=[...xml.matchAll(/<GUID>(.*?)<\/GUID>/g)].map(([,value])=>value);
 const remoteIds=[...xml.matchAll(/REMOTEID="([^"]+)"/g)].map(([,value])=>value);
 assert.equal(guidValues.length,prepared.vouchers.length,'every voucher must carry a stable GUID');
 assert.deepEqual(guidValues,remoteIds,'Tally GUID and REMOTEID must remain aligned');
 assert.equal(new Set(guidValues).size,guidValues.length,'each voucher must have a unique stable identifier');
 const parsed=spawnSync('python3',['-c',`
import sys
from decimal import Decimal
from xml.etree import ElementTree as ET
root=ET.fromstring(sys.stdin.buffer.read())
assert root.findtext('./HEADER/TALLYREQUEST')=='Import Data'
assert root.findtext('./BODY/IMPORTDATA/REQUESTDESC/REPORTNAME')=='Vouchers'
assert root.findtext('./BODY/IMPORTDATA/REQUESTDESC/STATICVARIABLES/SVCURRENTCOMPANY')=='मित्र & Sons'
vouchers=root.findall('./BODY/IMPORTDATA/REQUESTDATA/TALLYMESSAGE/VOUCHER')
assert len(vouchers)==2
assert [v.findtext('VOUCHERTYPENAME') for v in vouchers]==['Payment','Receipt']
assert all(v.findtext('DATE')=='20261012' for v in vouchers)
assert len({v.get('REMOTEID') for v in vouchers})==2
assert 'UPI/मित्र & Sons <verified>'==vouchers[0].findtext('NARRATION')
for voucher in vouchers:
 legs=voucher.findall('ALLLEDGERENTRIES.LIST')
 assert len(legs)>=2
 assert sum((Decimal(leg.findtext('AMOUNT')) for leg in legs),Decimal(0))==0
 for leg in legs:
  amount=Decimal(leg.findtext('AMOUNT'))
  assert leg.findtext('ISDEEMEDPOSITIVE')==('Yes' if amount<0 else 'No')
  assert leg.findtext('LEDGERNAME')
assert len(vouchers[0].findall('ALLLEDGERENTRIES.LIST'))==3
print('Tally voucher XML parses, balances exactly and keeps Unicode + escape semantics')
`],{input:xml,encoding:'utf8'});
 assert.equal(parsed.status,0,parsed.stderr||parsed.stdout);
 assert.equal(xmlText('bad\u0001string'),'bad string');
 for(const bad of ['bad\ud800','bad\udc00','bad\ufffe','bad\ufdd0','bad\u{1fffe}'])
  assert.throws(()=>xmlText(bad),/unsupported XML characters/);
 assert.equal(xmlText('सुरक्षित & <विश्लेषण>'),'सुरक्षित &amp; &lt;विश्लेषण&gt;');
 assert.equal(prepareVouchers([{...rows[0],currency:'USD'}],'Main Bank Ledger').issues.length,1);
 assert.equal(prepareVouchers([{...rows[0],review_required:true}],'Main Bank Ledger').issues.length,1);
 assert.equal(prepareVouchers([{...rows[0],transaction_date:'2026-02-30'}],'Main Bank Ledger').issues.length,1);
 assert.equal(prepareVouchers([{...rows[0],splits:[
  {label:'One',ledger_account:'Travel',amount:'10'},
  {label:'Two',ledger_account:'Meals',amount:'6'}
 ]}],'Main Bank Ledger').issues.length,1);
 assert.equal(prepareVouchers([{...rows[0],splits:[
  {label:'One',ledger_account:'Main Bank Ledger',amount:'15.75'}
 ]}],'Main Bank Ledger').issues.length,1);
 const received={...checked,id:'multi-bill',direction:'credit',amount:'20.0001',ledger_account:'Suspense A/c',
  bill_allocations:[{invoiceNumber:'INV & 001',ledger:'Party A',amount:'5.0001'},{invoiceNumber:'INV-002',ledger:'Party A',amount:'10'},{invoiceNumber:'INV-003',ledger:'Party B',amount:'1'}]};
 const billPreview=prepareVouchers([received],'Main Bank Ledger');
 assert.equal(billPreview.issues.length,0);
 assert.equal(billPreview.vouchers[0].entries.length,4);
 assert.equal(billPreview.vouchers[0].entries[0].amount,'15.0001');
 assert.equal(billPreview.vouchers[0].entries[0].billAllocations.length,2);
 const billXML=tallyXml(billPreview.vouchers,'Test Company');
 assert.equal((billXML.match(/<BILLALLOCATIONS.LIST>/g)||[]).length,3);
 assert.match(billXML,/<NAME>INV &amp; 001<\/NAME><BILLTYPE>Agst Ref<\/BILLTYPE><AMOUNT>5.0001<\/AMOUNT>/);
 assert.equal(prepareVouchers([{...received,amount:'1'}],'Main Bank Ledger').issues.length,1);
 assert.equal(prepareVouchers([{...received,splits:[{label:'Different party',amount:'20.0001',ledger_account:'Party C'}]}],'Main Bank Ledger').issues.length,1);
 assert.equal(prepareVouchers([{...received,voucher_type_override:'Contra'}],'Main Bank Ledger').issues.length,1);
 const route=await fs.readFile('app/api/export/tally/route.ts','utf8');
 assert.match(route,/has_plan_feature[\s\S]*tally_compatible_exports/,'CA paywall must be enforced in the export API');
 assert.match(route,/!ctx\.ca\|\|!ctx\.clientId/,'Tally export must require a selected CA client');
 const worker=await fs.readFile('app/api/queues/export/route.ts','utf8');
 assert.match(worker,/(?:preview|prepared)\.issues\.length[\s\S]*?exportWorkerOperation\(job\.id,workerId,'reject'\)/,'not all vouchers reviewed: reject queued generation');
 assert.match(route,/prepare_tally_statement_export/);
 assert.match(route,/send\('bankverto-exports'/);
 assert.match(route,/status:202/);
 assert.match(route,/export_tally_statement_snapshot/);
 assert(!route.includes('exportData('));
 assert.equal(prepareVouchers([{...rows[0],splits:[],ledger_account:null,review_required:true}],'Main Bank Ledger',{allowUnreviewed:true}).vouchers[0].entries[0].ledger,'Suspense A/c');
 assert.equal(prepareVouchers([{...rows[0],splits:[],ledger_account:'Cash'}],'Main Bank Ledger').vouchers[0].type,'Contra');
 assert.equal(indianFinancialYearForDate('2026-03-31'),'FY 2025-26');
 assert.equal(indianFinancialYearForDate('2026-04-01'),'FY 2026-27');
 assert.deepEqual(indianFinancialYearBounds('FY 2026-27'),{start:'2026-04-01',end:'2027-03-31'});
 const fyRows=[
  {...checked,id:'mar-31',transaction_date:'2026-03-31',value_date:'2026-04-01',direction:'debit',amount:'50.00',ledger_account:'Office Expenses',merchant_raw:'Boundary'},
  {...checked,id:'apr-02',transaction_date:'2026-04-02',value_date:'2026-04-02',direction:'credit',amount:'100.00',ledger_account:'Sales Revenue',merchant_raw:'Inside FY'},
 ];
 const warned=applyFinancialYearGuard(fyRows,'FY 2026-27',{action:'warn',dateBasis:'posting'});
 assert.equal(warned.outOfFyCount,1);
 assert.equal(warned.rows.length,2);
 const filtered=applyFinancialYearGuard(fyRows,'FY 2026-27',{action:'filter',dateBasis:'posting'});
 assert.deepEqual(filtered.rows.map(r=>r.id),['apr-02']);
 const clamped=applyFinancialYearGuard(fyRows,'FY 2026-27',{action:'clamp',dateBasis:'posting'});
 assert.equal(clamped.rows[0].transaction_date,'2026-04-01');
 const valueBasisVouchers=prepareVouchers([...fyRows].reverse(),'Main Bank Ledger',{dateBasis:'value'}).vouchers;
 assert.deepEqual(valueBasisVouchers.map(v=>v.id),['mar-31','apr-02']);
 assert.equal(valueBasisVouchers[0].date,'20260401');
 const xmlWithMasters=tallyXml(valueBasisVouchers,'Test Co',{inlineMasterLedgers:[{name:'Office Expenses',group:'Indirect Expenses'}]});
 assert.match(xmlWithMasters,/<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="Office Expenses" RESERVEDNAME="" ACTION="Create"><NAME>Office Expenses<\/NAME><PARENT>Indirect Expenses<\/PARENT><\/LEDGER><\/TALLYMESSAGE><TALLYMESSAGE/);
 // Inline master without group falls back to Suspense A/c, never blind Indirect Expenses
 const xmlUnknownMaster=tallyXml(valueBasisVouchers,'Test Co',{inlineMasterLedgers:[{name:'Mystery Ledger',group:null}]});
 assert.match(xmlUnknownMaster,/<LEDGER NAME="Mystery Ledger" RESERVEDNAME="" ACTION="Create"><NAME>Mystery Ledger<\/NAME><PARENT>Suspense A\/c<\/PARENT><\/LEDGER>/);
 // Direction vs category mismatch warning (and non-false-positive on refund link / refund type)
 const mismatchCheck=prepareVouchers([
  {...checked,id:'m1',direction:'credit',amount:'10.00',ledger_account:'Office Expenses',category_kind:'expense'},
  {...checked,id:'m2',direction:'credit',amount:'10.00',ledger_account:'Office Expenses',category_kind:'expense',has_refund_link:true},
  {...checked,id:'m3',direction:'credit',amount:'10.00',ledger_account:'Office Expenses',category_kind:'expense',transaction_type:'Refunds & Reversals'},
  {...checked,id:'m4',direction:'debit',amount:'10.00',ledger_account:'Sales Revenue',category_kind:'income'},
 ],'Main Bank Ledger');
 assert.equal(mismatchCheck.warnings.filter(w=>w.code==='direction_category_mismatch').length,2);
 assert.deepEqual(mismatchCheck.warnings.filter(w=>w.code==='direction_category_mismatch').map(w=>w.id),['m1','m4']);
 // Sub-paise (>2 decimal) INR warning
 const subPaiseCheck=prepareVouchers([{...checked,id:'sp1',direction:'debit',amount:'10.005',ledger_account:'Office Expenses'}],'Main Bank Ledger');
 assert.equal(subPaiseCheck.warnings.filter(w=>w.code==='sub_paise_precision').length,1);
 // Narration truncation + control char stripping
 const longText='Word '.repeat(160)+'\u0001end';
 const truncated=truncateNarration(longText,120);
 assert.ok(truncated.length<=120&&truncated.endsWith('…')&&!/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(truncated));
 // BANKALLOCATIONS.LIST: TallyPrime-safe TRANSACTIONTYPE, TRANSFERMODE, BANKPARTYNAME, split voucher party
 const bankAllocCheck=prepareVouchers([
  {...checked,id:'ba1',direction:'debit',amount:'25.00',payment_rail:'upi',bank_reference:'UTR123456',merchant_name:'Vendor Co',
   splits:[{label:'Base',ledger_account:'Office Expenses',amount:'20.00'},{label:'GST',ledger_account:'Input CGST',amount:'5.00'}]},
  {...checked,id:'ba2',direction:'debit',amount:'15.00',payment_rail:'atm',ledger_account:'Cash'},
 ],'Main Bank Ledger');
 const bankAllocXml=tallyXml(bankAllocCheck.vouchers,'Test Co');
 assert.match(bankAllocXml,/<TRANSACTIONTYPE>e-Fund Transfer<\/TRANSACTIONTYPE><TRANSFERMODE>UPI<\/TRANSFERMODE><INSTRUMENTNUMBER>UTR123456<\/INSTRUMENTNUMBER><PAYMENTFAVOURING>Vendor Co<\/PAYMENTFAVOURING><BANKPARTYNAME>Vendor Co<\/BANKPARTYNAME>/);
 assert.match(bankAllocXml,/<TRANSACTIONTYPE>Others<\/TRANSACTIONTYPE><TRANSFERMODE>ATM<\/TRANSFERMODE>/);
 // Contra pair balanced zero-sum
 const contraPair=prepareVouchers([
  {...checked,id:'cp-d',direction:'debit',amount:'500',contra_pair_id:'pair-1',bank_ledger:'HDFC Bank',paired_bank_ledger:'ICICI Bank'},
  {...checked,id:'cp-c',direction:'credit',amount:'500',contra_pair_id:'pair-1',bank_ledger:'ICICI Bank',paired_bank_ledger:'HDFC Bank',is_contra_secondary:true},
 ],'HDFC Bank');
 assert.equal(contraPair.vouchers.length,1);
 assert.equal(contraPair.vouchers[0].type,'Contra');
 const contraXml=tallyXml(contraPair.vouchers,'Test Co');
 assert.match(contraXml,/<VOUCHERTYPENAME>Contra<\/VOUCHERTYPENAME>/);
 // Hardened invariants: PARTYLEDGERNAME in entries, ISPARTYLEDGER on party/bill only, collapsed newlines, .00 padding, INSTRUMENTNUMBER cap
 const longRef='UTR-'+'X'.repeat(80);
 const hardenedRows=[
  {...checked,id:'h-split',direction:'debit',amount:'118',merchant_name:'Acme Vendor Display Only',description:'Line 1\r\nLine 2\t  extra   spaces',bank_reference:longRef,payment_rail:'neft',
   splits:[{label:'Base',ledger_account:'Office Fees',amount:'100'},{label:'CGST',ledger_account:'Input CGST',amount:'9'},{label:'SGST',ledger_account:'Input SGST',amount:'9'}]},
  {...checked,id:'h-bills',direction:'credit',amount:'300',ledger_account:'Suspense A/c',
   bill_allocations:[{invoiceNumber:'INV-1',ledger:'Customer A',amount:'270'}]},
 ];
 const hardenedXml=tallyXml(prepareVouchers(hardenedRows,'Main Bank Ledger').vouchers,'Test Co');
 const hardenedCheck=spawnSync('python3',['-c',`
import sys
from xml.etree import ElementTree as ET
r=ET.fromstring(sys.stdin.buffer.read())
vs={v.findtext('GUID'):v for v in r.findall('.//VOUCHER')}
sp=vs['bv-h-split']
sp_legs=sp.findall('ALLLEDGERENTRIES.LIST')
sp_names=[lg.findtext('LEDGERNAME') for lg in sp_legs]
assert sp.findtext('PARTYLEDGERNAME')=='Office Fees' and sp.findtext('PARTYLEDGERNAME') in sp_names
assert sp.findtext('NARRATION')=='Line 1 Line 2 extra spaces (Ref: '+'UTR-'+'X'*80+')'
assert [lg.findtext('ISPARTYLEDGER') for lg in sp_legs]==['Yes','No','No','No']
assert [lg.findtext('AMOUNT') for lg in sp_legs]==['-100.00','-9.00','-9.00','118.00']
ba=sp_legs[-1].find('BANKALLOCATIONS.LIST')
assert len(ba.findtext('INSTRUMENTNUMBER'))==50
bl=vs['bv-h-bills']
bl_legs=bl.findall('ALLLEDGERENTRIES.LIST')
assert [lg.findtext('AMOUNT') for lg in bl_legs]==['270.00','30.00','-300.00']
assert [lg.findtext('ISPARTYLEDGER') for lg in bl_legs]==['Yes','No','No']
`],{input:hardenedXml,encoding:'utf8'});
 assert.equal(hardenedCheck.status,0,hardenedCheck.stderr||hardenedCheck.stdout);
 // IST Indian FY boundary: 2026-03-31T20:00Z is 2026-04-01T01:30+05:30 -> FY 2026-27
 assert.equal(defaultIndianFyIst(new Date('2026-03-31T20:00:00.000Z')),'FY 2026-27');
 assert.equal(defaultIndianFyIst(new Date('2026-03-31T18:00:00.000Z')),'FY 2025-26');
 console.log('PASS Tally import XML parse, exact debit/credit balance, Unicode safety, review and CA entitlement gates');
}finally{await fs.rm(directory,{recursive:true,force:true});}
