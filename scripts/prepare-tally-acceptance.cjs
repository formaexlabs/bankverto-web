// Synthetic TallyPrime acceptance pack generator.
// Any QA rules created during live acceptance runs (e.g. BANKVERTO_QA_RECEIPT_*)
// must be scoped strictly to isolated QA test workspaces and cleaned up after runs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const path=require('node:path');
const ts=require('typescript');
const loaded=new Map();
function local(file){
 const filename=path.resolve(file);
 if(loaded.has(filename))return loaded.get(filename);
 const mod=new Module(filename,module);mod.filename=filename;mod.paths=module.paths;
 const resolve=mod.require.bind(mod);
 mod.require=name=>name.startsWith('./')||name.startsWith('../')?(name.endsWith('.mjs')?resolve(path.resolve(path.dirname(filename),name)):local(path.resolve(path.dirname(filename),name.endsWith('.ts')?name:name+'.ts'))):resolve(name);
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
 loaded.set(filename,mod.exports);return mod.exports;
}
async function main(){
 const destination=process.argv[2];
 if(!destination)throw Error('Specify a new output directory outside the repository.');
 const {prepareVouchers,tallyXml}=local('lib/accounting.ts');
 const {tallyWorkbook}=local('lib/exports/tally-xlsx.ts');
 const common={transaction_date:'2026-11-20',currency:'INR',review_required:false,category_review_required:false,merchant_name_incomplete:false};
 const rows=[
 {...common,id:'qa-payment-001',direction:'debit',amount:'125.50',ledger_account:'QA Expenses',merchant_raw:'UPI / Synthetic & Co',bank_reference:'QA-UPI-001',payment_rail:'upi'},
 {...common,id:'qa-receipt-002',direction:'credit',amount:'950.00',ledger_account:'QA Sales',merchant_raw:'NEFT / Synthetic receipt',payment_rail:'neft'},
 {...common,id:'qa-contra-003',direction:'debit',amount:'200.00',ledger_account:'Cash',ledger_kind:'cash',merchant_raw:'Cash withdrawal'},
 {...common,id:'qa-cheque-004',direction:'debit',amount:'75.25',ledger_account:'QA Expenses',merchant_raw:'Cheque payment',bank_reference:'000123',payment_rail:'cheque'},
 {...common,id:'qa-bills-005',direction:'credit',amount:'300.00',ledger_account:'QA Suspense',merchant_raw:'Receipt for QA invoices',bill_allocations:[{invoiceNumber:'QA-INV-A',ledger:'QA Party',amount:'120.00'},{invoiceNumber:'QA-INV-B',ledger:'QA Party',amount:'150.00'}]},
 {...common,id:'qa-suspense-006',direction:'debit',amount:'20.00',merchant_raw:'Unmapped synthetic payment',review_required:true},
 ];
 const company='Bankverto Synthetic QA',bank='QA Bank',suspense='QA Suspense';
 const strict=prepareVouchers(rows,bank,{suspenseLedger:suspense});
 assert.equal(strict.issues.length,1);assert.equal(strict.issues[0].id,'qa-suspense-006');
 const result=prepareVouchers(rows,bank,{suspenseLedger:suspense,allowUnreviewed:true});
 assert.equal(result.issues.length,0);assert.equal(result.vouchers.length,6);
 const xml=tallyXml(result.vouchers,company),xlsx=await tallyWorkbook(result.vouchers);
 fs.mkdirSync(destination,{recursive:false});
 fs.writeFileSync(path.join(destination,'bankverto-tally-qa.xml'),xml,{flag:'wx'});
 fs.writeFileSync(path.join(destination,'bankverto-tally-qa.xlsx'),xlsx,{flag:'wx'});
 fs.writeFileSync(path.join(destination,'expected.json'),JSON.stringify({company,bank,suspense,expectedVoucherCount:6,expectedByType:{Payment:3,Receipt:2,Contra:1},expectedBillReferences:['QA-INV-A','QA-INV-B'],rows,vouchers:result.vouchers},null,2),{flag:'wx'});
 console.log('Generated six synthetic vouchers; strict review and explicit suspense behavior verified.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
