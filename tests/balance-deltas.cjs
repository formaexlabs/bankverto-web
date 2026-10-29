const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(file,overrides={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports}
const {balanceDeltas}=compile('lib/balance-deltas.ts',{'./decimal-format':compile('lib/decimal-format.ts')});
const row=(id,sequence,date,balance,amount='10',direction='debit')=>({id,document_id:'synthetic',statement_sequence:sequence,transaction_date:date,running_balance:balance,amount,direction,currency:'INR'});
const previous=row('first',1,'2026-09-13','9007199254740993.1234');const next=row('next',2,'2026-09-14','9007199254740983.1235');
assert.equal(balanceDeltas([previous,next]).get('next'),'0.0001');
assert.equal(balanceDeltas([{...next,statement_sequence:1},{...previous,statement_sequence:2}]).get('next'),'0.0001');
for(const changed of [{...next,document_id:'other'},{...next,currency:'XXX'},{...next,statement_sequence:3},{...next,running_balance:null},{...next,transaction_date:previous.transaction_date}])assert.equal(balanceDeltas([previous,changed]).size,0);
assert.equal(balanceDeltas([previous,next,{...next,id:'duplicate'}]).size,0);
assert.equal(previous.running_balance,'9007199254740993.1234');
console.log('PASS exact display-only deltas, descending ledgers, document/currency/sequence boundaries and ambiguous-order abstention');
