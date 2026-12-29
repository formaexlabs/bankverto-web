const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),path=require('node:path');
const {spawnSync}=require('node:child_process');
function compile(file,mocks={}){const filename=path.resolve(file),m=new Module(filename,module);m.filename=filename;m.paths=module.paths;const req=m.require.bind(m);m.require=name=>name in mocks?mocks[name]:name.startsWith('.')?(name.endsWith('.mjs')?req(path.resolve(path.dirname(filename),name)):compile(path.resolve(path.dirname(filename),name.endsWith('.ts')?name:name+'.ts'))):req(name);m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);return m.exports;}
const accounting=compile('lib/accounting.ts'),masters=compile('lib/tally-masters.ts'),serialize=compile('lib/exports/serialize.ts');
const charter=[{name:'Bank',group:'Bank Accounts'},{name:'Suspense A/c',group:'Suspense A/c'},{name:'Existing',group:'Indirect Expenses'},{name:'Customer',group:'Sundry Debtors'}];
const ready={id:'synthetic',transaction_date:'2026-11-27',amount:'20.00',direction:'debit',currency:'INR',review_required:false,category_review_required:false,merchant_name_incomplete:false};
const rows=[{...ready,ledger_account:'A & B <Party>'},{...ready,id:'case',ledger_account:'existing'},{...ready,id:'contra',ledger_account:'New Cash',voucher_type_override:'Contra'},{...ready,id:'bill',bill_allocations:[{invoiceNumber:'INV-1',ledger:'New invoice party',amount:'20.00'}]},{...ready,id:'split',ledger_account:'Another Vendor'}];
const vouchers=accounting.prepareVouchers(rows,'Bank').vouchers;
const allowed=masters.missingTallyMasters(vouchers,charter,'Bank','Suspense A/c');
assert.deepEqual(allowed.names,['A & B <Party>','Another Vendor']);
assert.deepEqual(masters.missingTallyMasters(vouchers,charter,'Wrong Bank','Suspense A/c'),{names:[],groups:[]});
const picks=[{name:'A & B <Party>',group:'Indirect Expenses'}];
const xml=masters.tallyMasterXml('Synthetic & Co',picks,allowed);
const parsed=spawnSync('python3',['-c',`
import sys
import xml.etree.ElementTree as ET
r=ET.fromstring(sys.stdin.buffer.read())
assert r.findtext('./HEADER/TALLYREQUEST')=='Import Data'
assert r.findtext('./BODY/IMPORTDATA/REQUESTDESC/REPORTNAME')=='All Masters'
assert r.findtext('./BODY/IMPORTDATA/REQUESTDESC/STATICVARIABLES/SVCURRENTCOMPANY')=='Synthetic & Co'
ledgers=r.findall('.//LEDGER')
assert len(ledgers)==1
assert ledgers[0].get('ACTION')=='Create'
assert ledgers[0].get('NAME')=='A & B <Party>'
assert ledgers[0].findtext('NAME')=='A & B <Party>'
assert ledgers[0].findtext('PARENT')=='Indirect Expenses'
assert not r.findall('.//VOUCHER') and not r.findall('.//OPENINGBALANCE')
`],{input:xml,encoding:'utf8'});
assert.equal(parsed.status,0,parsed.stderr);
for(const p of [[{name:'Unrelated',group:'Indirect Expenses'}],[{name:'Existing',group:'Indirect Expenses'}],[{name:'existing',group:'Indirect Expenses'}],[{name:'New Cash',group:'Bank Accounts'}],[{name:'New invoice party',group:'Sundry Debtors'}],[{name:'A & B <Party>',group:'Invented group'}],[{...picks[0],openingBalance:'1'}],[...picks,...picks]])assert.throws(()=>masters.tallyMasterXml('Synthetic & Co',p,allowed));
let auth=true,manager=true,feature=true,rate=true,docAccess=true,profileMatch=true,audits=[],queueCalls=0;
const workspace='10000000-0000-4000-8000-000000000001',client='10000000-0000-4000-8000-000000000002',doc='10000000-0000-4000-8000-000000000003';
const s={from(table){let filters={};return{select(){return this},eq(k,v){filters[k]=v;return this},maybeSingle:async()=>{assert.equal(filters.workspace_id,workspace);if(table==='documents'){assert.equal(filters.id,doc);assert.equal(filters['client_documents.client_id'],client);return{data:docAccess?{id:doc,status:'completed'}:null}}assert.equal(table,'ca_tally_profiles');assert.equal(filters.client_id,client);return{data:{company:'Synthetic & Co',bank_ledger:profileMatch?'Bank':'Wrong Bank',suspense_ledger:'Suspense A/c',ledgers:charter}};}}},rpc:async(name,args)=>{if(name==='has_plan_feature'){assert.equal(args.p_workspace_id,workspace);assert.equal(args.p_feature_key,'tally_compatible_exports');return{data:feature}}if(name==='consume_api_quota'){assert.equal(args.p_bucket,'export');return{data:rate}}if(name==='export_tally_statement_snapshot'){assert.deepEqual(args,{p_document_id:doc,p_client_id:client});return{data:rows}}if(name==='prepare_tally_statement_export'){queueCalls++;return{error:{message:'test'}}}throw Error(name)}};
const {POST}=compile('app/api/export/tally/route.ts',{'next/server':require('next/server'),'@/lib/workflow-context':{UUID:/^[0-9a-f-]{36}$/,workflowContext:async(_request,requireManager)=>{assert.equal(requireManager,true);return !auth||!manager?{error:new Response(null,{status:auth?403:401})}:{s,user:{id:'owner'},workspaceId:workspace,clientId:client,ca:true,manager:true}}},'@/lib/accounting':accounting,'@/lib/tally-masters':masters,'@/lib/exports/serialize':serialize,'@/lib/decimal-format':compile('lib/decimal-format.ts'),'@/lib/transaction-meaning':{transactionMeaning:()=>({label:'',reason:'',source:'none'})},'@/lib/audit':{recordAudit:async(_s,event)=>audits.push(event)}});
const post=body=>POST(new Request('https://bankverto.com/api/export/tally?workspaceId='+workspace+'&clientId='+client,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId:doc,company:'Synthetic & Co',bankLedger:'Bank',suspenseLedger:'Suspense A/c',...body})}));
(async()=>{
 let res=await post({download:false});assert.equal(res.status,200);const preview=await res.json();assert.deepEqual(preview.masterOptions,allowed);assert(preview.issueCount>0);assert(preview.ready<preview.count);
 const request={masterSelections:picks,confirmMasters:true};
 auth=false;assert.equal((await post(request)).status,401);auth=true;
 manager=false;assert.equal((await post(request)).status,403);manager=true;
 feature=false;assert.equal((await post(request)).status,403);feature=true;
 rate=false;assert.equal((await post(request)).status,429);rate=true;
 docAccess=false;assert.equal((await post(request)).status,400);docAccess=true;
 assert.equal((await post({...request,confirmMasters:false})).status,400);
 assert.equal((await post({...request,download:true})).status,400);assert.equal(queueCalls,0);
 profileMatch=false;assert.equal((await post(request)).status,409);profileMatch=true;
 assert.equal((await post({...request,masterSelections:[{name:'Unrelated',group:'Indirect Expenses'}]})).status,400);
 res=await post(request);assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');assert.equal(await res.text(),xml);assert.equal(audits.length,1);assert.equal(audits[0].action,'tally_ledger_masters_exported');assert.deepEqual(audits[0].metadata,{client_id:client,count:1});assert.equal(queueCalls,0);
 // Single-pass XML entity unescaping: &amp;lt; must decode once to &lt;, never <
 const unescaped=masters.parseTallyXmlMasterLedgers('<ENVELOPE><BODY><LEDGER NAME="Foo &amp;lt;Bar&amp;gt; &amp;amp; Co"><NAME>Foo &amp;lt;Bar&amp;gt; &amp;amp; Co</NAME><PARENT>Indirect Expenses</PARENT></LEDGER></BODY></ENVELOPE>');
 assert.equal(unescaped[0].name,'Foo &lt;Bar&gt; &amp; Co');
 // Inline master group suggestion must not blindly default unknown/credit/income to Indirect Expenses
 assert.equal(masters.suggestInlineMasterGroup({coaGroup:'Sales Accounts',categoryKind:'expense'}),'Sales Accounts');
 assert.equal(masters.suggestInlineMasterGroup({categoryKind:'income'}),'Indirect Incomes');
 assert.equal(masters.suggestInlineMasterGroup({ledgerKind:'cash'}),'Cash-in-Hand');
 assert.equal(masters.suggestInlineMasterGroup({ledgerKind:'bank'}),'Bank Accounts');
 assert.equal(masters.suggestInlineMasterGroup({direction:'credit'}),'Suspense A/c');
 // Non-default export options (e.g. dateBasis=value) must NOT silently drop into the queue RPC
 const qBefore=queueCalls;
 const customPreview=await post({download:false,dateBasis:'value',includeInlineMasters:true});
 assert.equal(customPreview.status,200);
 const customBody=await customPreview.json();
 assert.equal(customBody.inlineMasterOverflow,false);
 assert.equal(queueCalls,qBefore);
 // Preview summary stats present and exact
 assert.ok(customBody.summary&&typeof customBody.summary.totalDebit==='string'&&typeof customBody.summary.totalCredit==='string');
 assert.equal(customBody.summary.totalDebit,customBody.summary.totalCredit);
 // Numeric XML entities (&#8377;, &#x20B9;), single-quoted attrs & self-closing tags
 const numericParsed=masters.parseTallyXmlMasterLedgers("<ENVELOPE><BODY><LEDGER NAME='Fees &#8377; &amp; Charges &#x20B9;'><PARENT>Indirect Expenses</PARENT></LEDGER><LEDGER NAME='Self Closed'/><LEDGER NAME='Bad &#x0; Ctrl'><PARENT>Indirect Expenses</PARENT></LEDGER></BODY></ENVELOPE>");
 assert.equal(numericParsed[0].name,'Fees ₹ & Charges ₹');
 assert.equal(numericParsed[1].name,'Self Closed');
 assert.equal(numericParsed[2].name,'Bad  Ctrl');
 // Case-insensitive CoA match preserves canonical casing
 const caseMatched=serialize.prepareValidatedTallyVouchers({
  rows:[{...ready,id:'cm-1',ledger_account:'office expenses'}],
  bankLedger:'bank',
  suspenseLedger:'Suspense A/c',
  company:'Synthetic & Co',
  ledgers:[{name:'Bank',group:'Bank Accounts'},{name:'Office Expenses',group:'Indirect Expenses'}],
 });
 assert.equal(caseMatched.issues.length,0);
 assert.equal(caseMatched.vouchers[0].entries[0].ledger,'Office Expenses');
 assert.equal(caseMatched.vouchers[0].entries[1].ledger,'Bank');
 // Out-of-FY rows with fyAction=warn must block silent queue bypass with HTTP 409
 const fyBlockedRes=await post({download:true,financialYear:'FY 2025-26',fyAction:'warn'});
 assert.equal(fyBlockedRes.status,409);
 assert.equal(queueCalls,qBefore);
 // Inline masters >100 must block download with HTTP 409
 const manyLedgers=Array.from({length:101},(_,i)=>({name:'Vendor '+String(i).padStart(3,'0'),group:'Indirect Expenses'}));
 const sMany={
  from(table){return{select(){return this},eq(){return this},maybeSingle:async()=>table==='documents'?{data:{id:doc,status:'completed'}}:{data:{company:'Synthetic & Co',bank_ledger:'Bank',suspense_ledger:'Suspense A/c',ledgers:[...charter,...manyLedgers]}}}},
  rpc:async(name,args)=>{if(name==='export_tally_statement_snapshot')return{data:manyLedgers.map((l,i)=>({...ready,id:'m-'+i,ledger_account:l.name}))};return s.rpc(name,args);},
 };
 const {POST:POSTMany}=compile('app/api/export/tally/route.ts',{'next/server':require('next/server'),'@/lib/workflow-context':{UUID:/^[0-9a-f-]{36}$/,workflowContext:async()=>({s:sMany,user:{id:'owner'},workspaceId:workspace,clientId:client,ca:true,manager:true})},'@/lib/accounting':accounting,'@/lib/tally-masters':masters,'@/lib/exports/serialize':serialize,'@/lib/decimal-format':compile('lib/decimal-format.ts'),'@/lib/transaction-meaning':{transactionMeaning:()=>({label:'',reason:'',source:'none'})},'@/lib/audit':{recordAudit:async()=>{}}});
 const overflowRes=await POSTMany(new Request('https://bankverto.com/api/export/tally?workspaceId='+workspace+'&clientId='+client,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId:doc,company:'Synthetic & Co',bankLedger:'Bank',suspenseLedger:'Suspense A/c',download:true,includeInlineMasters:true})}));
 assert.equal(overflowRes.status,409);
 const overflowBody=await overflowRes.json();
 assert.equal(overflowBody.code,'inline_master_overflow');
 console.log('PASS separate Tally master XML, explicit groups, candidate/duplicate/linked-bill safeguards, manager/plan/client/rate checks, confirmation, audit, single-pass entity decode and no silent queue option drop');
})().catch(e=>{console.error(e);process.exitCode=1;});
