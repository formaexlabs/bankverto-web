const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const {csvCell}=(()=>{
 const src=fs.readFileSync('lib/exports.ts','utf8'),r=src.match(/export function csvCell\([\s\S]+?\n\}/);
 assert(r,'reuse exact existing CSV injection prevention');
 const m=new Module('csv-cell.ts',module);m.filename='csv-cell.ts';m.paths=module.paths;
 m._compile(ts.transpileModule(r[0],{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,'csv-cell.ts');
 return m.exports;
})();
const file='lib/accounting-import-csv.ts';
const m=new Module(file,module);m.filename=file;m.paths=module.paths;
const original=m.require.bind(m);m.require=name=>name==='./exports'?{csvCell}:original(name);
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,file);
const {accountingImportCsv}=m.exports;
const sample=[{
 transaction_date:'2026-10-11',amount:'9007199254740.1100',currency:'INR',
 direction:'credit',merchant_name:'=HYPERLINK("https://example.test","malware")',
 merchant_raw:'UPI/Card 012345',bank_reference:'UPI-12345'
},{
 transaction_date:'2026-10-12',amount:'123.4500',currency:'INR',direction:'debit',
 merchant_name:'Café & Co',merchant_raw:'Café purchase',bank_reference:'REF-123'
}];
const q=accountingImportCsv(sample,'quickbooks');
assert.equal(q.rows,2);assert.equal(q.currency,'INR');assert.match(q.csv,/Date","Description","Amount/);
assert.match(q.csv,/11\/10\/2026/);assert.match(q.csv,/9007199254740\.1100/);
assert.match(q.csv,/-123\.4500/);assert.match(q.csv,/'=HYPERLINK/,'spreadsheet formula should be a literal cell');
const x=accountingImportCsv(sample,'xero');
assert.match(x.csv,/Date","Amount","Payee","Description","Reference/);
assert.match(x.csv,/UPI-12345/);assert.match(x.csv,/Café/);
assert.match(x.csv,/\r\n/,'CRLF rows');
for(const item of [
 {amount:'NaN'}, {amount:'1e6'}, {amount:0},
 {transaction_date:'2026-02-30'}, {direction:'unknown'}, {currency:'usd'}
]){
 const row={...sample[0],...item};
 assert.throws(()=>accountingImportCsv([row],'xero'),/invalid_|mixed_currency/);
}
assert.throws(()=>accountingImportCsv([{...sample[0],currency:'INR'},{...sample[1],currency:'USD'}],'xero'),/mixed_currency/);
assert.throws(()=>accountingImportCsv([],'xero'),/no_statement_transactions/);
assert.throws(()=>accountingImportCsv(Array.from({length:1001},()=>sample[0]),'xero'),/row_limit/);
const long=Array.from({length:1000},()=>({...sample[0],merchant_name:'界'.repeat(250)}));
assert.throws(()=>accountingImportCsv(long,'quickbooks'),/350kb_limit/);
console.log('PASS QuickBooks/Xero CSV layouts, exact signed decimals, formula injection, dates, single-currency and file caps');
