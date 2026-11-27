import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';

const directory=await fs.mkdtemp(path.join(os.tmpdir(),'bankverto-tally-import-'));
try{
 for(const name of ['decimal-format','transaction-filters','accounting']){
  const source=await fs.readFile('lib/'+name+'.ts','utf8');
  const js=ts.transpileModule(source,{compilerOptions:{
   target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext
  }}).outputText.replace(/from '(\.\/[^']+)'/g,"from '$1.mjs'");
  await fs.writeFile(path.join(directory,name+'.mjs'),js);
 }
 const {xmlText,prepareVouchers,tallyXml}=await import(pathToFileURL(path.join(directory,'accounting.mjs')));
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
 const route=await fs.readFile('app/api/export/tally/route.ts','utf8');
 assert.match(route,/has_plan_feature[\s\S]*tally_compatible_exports/,'CA paywall must be enforced in the export API');
 assert.match(route,/!ctx\.ca\|\|!ctx\.clientId/,'Tally export must require a selected CA client');
 assert.match(route,/if\(preview\.issues\.length\)return NextResponse\.json/,'not all vouchers reviewed: reject download');
 assert.match(route,/Content-Disposition/);
 assert.match(route,/export_tally_statement_snapshot/);
 assert(!route.includes('exportData('));
 assert.equal(prepareVouchers([{...rows[0],splits:[],ledger_account:null,review_required:true}],'Main Bank Ledger',{allowUnreviewed:true}).vouchers[0].entries[0].ledger,'Suspense A/c');
 assert.equal(prepareVouchers([{...rows[0],splits:[],ledger_account:'Cash'}],'Main Bank Ledger').vouchers[0].type,'Contra');
 console.log('PASS Tally import XML parse, exact debit/credit balance, Unicode safety, review and CA entitlement gates');
}finally{await fs.rm(directory,{recursive:true,force:true});}
