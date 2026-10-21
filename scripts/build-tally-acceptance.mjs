// Produce synthetic external-import files with Bankverto's actual exporter.
// No production data, credentials, or accounting books are read.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';

const output=path.resolve('docs/proofs/acceptance-2026-10-21/tally-test-pack');
const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'bankverto-tally-pack-'));
const company=process.argv[2]||'Bankverto Acceptance Test';
try{
 await fs.mkdir(output,{recursive:true});
 for(const name of ['decimal-format','transaction-filters','accounting']){
  const source=await fs.readFile('lib/'+name+'.ts','utf8');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/from '(\.\/[^']+)'/g,"from '$1.mjs'");
  await fs.writeFile(path.join(temporary,name+'.mjs'),js);
 }
 const {prepareVouchers,tallyXml,xmlText}=await import(pathToFileURL(path.join(temporary,'accounting.mjs')));
 const checked={transaction_date:'2026-04-01',currency:'INR',review_required:false,category_review_required:false,merchant_name_incomplete:false};
 const rows=[
  {...checked,id:'acceptance-20261021-payment-split',direction:'debit',amount:'15.75',merchant_raw:'SYNTHETIC: मित्र & Sons <split payment>',splits:[{label:'Travel',ledger_account:'BV Test Travel & Expenses',amount:'10.25'},{label:'Food',ledger_account:'BV Test Staff Welfare',amount:'5.50'}]},
  {...checked,id:'acceptance-20261021-receipt',direction:'credit',amount:'100.25',ledger_account:'BV Test Other Income',merchant_raw:'SYNTHETIC: José & José <receipt>'},
 ];
 const bank='BV Test Bank';
 const {vouchers,issues}=prepareVouchers(rows,bank);
 if(issues.length||vouchers.length!==2)throw Error('Acceptance source was not exportable');
 await fs.writeFile(path.join(output,'02-vouchers.xml'),tallyXml(vouchers,company));
 const masters=[{name:bank,parent:'Bank Accounts'},{name:'BV Test Travel & Expenses',parent:'Indirect Expenses'},{name:'BV Test Staff Welfare',parent:'Indirect Expenses'},{name:'BV Test Other Income',parent:'Indirect Incomes'}];
 const body=masters.map(m=>`<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${xmlText(m.name)}" ACTION="Create"><NAME>${xmlText(m.name)}</NAME><PARENT>${m.parent}</PARENT><ISBILLWISEON>No</ISBILLWISEON><OPENINGBALANCE>0</OPENINGBALANCE></LEDGER></TALLYMESSAGE>`).join('');
 await fs.writeFile(path.join(output,'01-test-ledgers.xml'),`<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${xmlText(company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${body}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`);
 await fs.writeFile(path.join(output,'expected-results.json'),JSON.stringify({synthetic:true,company,date:'2026-04-01',masters:masters.map(x=>x.name),voucher_count:2,payment:'15.75',receipt:'100.25',bank_net_debit:'84.50',split_debits:['10.25','5.50'],narrations:rows.map(x=>x.merchant_raw),required_import_errors:0,required_import_exceptions:0,status:'Awaiting actual TallyPrime import; generation and XML parsing alone are not acceptance'},null,2)+'\n');
 console.log('Synthetic Tally pack generated: two vouchers, four test ledgers, expected net bank debit INR 84.50');
}finally{await fs.rm(temporary,{recursive:true,force:true});}
