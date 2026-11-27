const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module');
function load(file,mocks={}){const m=new Module(file,module);m.filename=file;m.paths=module.paths;const req=m.require.bind(m);m.require=n=>mocks[n]||req(n);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports}
const filters=load('lib/transaction-filters.ts'),evidence=load('lib/statement-evidence.ts'),{accountStatementHealth}=load('lib/account-statement-health.ts',{'./transaction-filters':filters,'./statement-evidence':evidence,'./fy-statement-coverage':{financialYearStart:d=>d.getUTCMonth()<3?d.getUTCFullYear()-1:d.getUTCFullYear()}});
const s=(start,end,balance,currency='INR',extra={})=>({review_period_start:start,review_period_end:end,statement_metadata:{currency,closing_balance:balance,closing_balance_source:balance===null?null:"statement_label_model",...extra}});
const records=[s('2026-04-01','2026-04-15','123'),s('2026-04-16','2026-04-30','125'),s('2026-06-01','2026-06-30','100','USD'),s('2026-07-01','2026-07-31',null,'INR',{balance_reconciliation:{printed_order:'ascending',opening:'100',closing:'999'}}),s(null,null,'599')];
const r=accountStatementHealth(records,'INR','2026-08-19');
assert.deepEqual(r.missingMonths,['2026-05','2026-06']);
assert.equal(r.unknownPeriods,2);
assert.equal(r.balanceDate,'2026-07-31');assert.equal(r.balance,null);
assert.deepEqual(r.history,[{date:'2026-04-15',balance:'123'},{date:'2026-04-30',balance:'125'}]);
assert.equal(accountStatementHealth([s('2026-04-01','2026-04-30','1'),s('2026-04-01','2026-04-30','2')],'INR','2026-05-01').balance,null);
console.log('PASS account coverage is source-period based, handles gaps, excludes historical calculated or conflicting balances and keeps currencies distinct');
