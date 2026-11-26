const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const afterTasks=[];const enrichment=[];
function load(file,client){const m=new Module(file,module);m.filename=file;m.paths=module.paths;const native=m.require.bind(m);m.require=name=>name==='@/lib/decimal-format'?load('lib/decimal-format.ts'):name==='next/server'?{...require('next/server'),after:callback=>afterTasks.push(callback)}:name==='@/lib/processing/statement-job'?{enrichReviewedStatement:async documentId=>enrichment.push(documentId)}:name==='@/lib/supabase/server'?{createClient:async()=>client}:name==='@/lib/delete-statement'?{deleteStatement:async()=>({ok:true})}:name==='@/lib/transaction-filters'?{validCalendarDate:s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s).toISOString().slice(0,10)===s}:native(name);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports}
(async()=>{
 const evidence=load('lib/statement-evidence.ts');
 assert.deepEqual(evidence.inferredColumnNames({column_resolution:{inferred_fields:['date','description','amount','amount','evil','constructor','__proto__']}}),['date','description','amount']);
 assert.deepEqual(evidence.inferredColumnNames(null),[]);
 assert.deepEqual(evidence.pendingStatementRows({review_pending_rows:[null,{}, {statement_sequence:1,review_pending_fields:['direction']}]}).length,1);
 assert.deepEqual(evidence.missingCheckLabels({review_pending_rows:[],extraction_quality:{missing_checks:['transaction_year','direction','running_balance_chain','evil']}}),['The running balance chain is unavailable or incomplete.']);
 const rows=[
  {statement_sequence:1,transaction_date:'2026-11-01',running_balance:'100.0001',amount:'10.0001',direction:'credit',currency:'KWD'},
  {statement_sequence:2,transaction_date:'2026-11-02',running_balance:'99.0000',amount:'1.0001',direction:'debit',currency:'KWD'},
 ];
 assert.deepEqual(evidence.calculatedStatementBalances(rows,2,{}),{opening:'90.00',closing:'99.00',currency:'KWD',basis:'full_running_balance'});
 const reversed=rows.toReversed().map((row,index)=>({...row,statement_sequence:index+1}));
 assert.deepEqual(evidence.calculatedStatementBalances(reversed,2,{}),{opening:'90.00',closing:'99.00',currency:'KWD',basis:'full_running_balance'});
 assert.equal(evidence.calculatedStatementBalances(rows,3,{}),null);
 assert.equal(evidence.calculatedStatementBalances(rows,2,{opening_balance:'91.00'}),null);
 assert.equal(evidence.calculatedStatementBalances(rows,2,{review_pending_count:1}),null);
 for(const patch of [{running_balance:'98.99'},{statement_sequence:3},{currency:'USD'}])assert.equal(evidence.calculatedStatementBalances([rows[0],{...rows[1],...patch}],2,{}),null);
 const sparse=[rows[0],{...rows[1],running_balance:null}];
 assert.deepEqual(evidence.calculatedStatementBalances(sparse,2,{}),{opening:'90.00',closing:'99.00',currency:'KWD',basis:'single_running_balance'});
 assert.deepEqual(evidence.calculatedStatementBalances([rows[0]],1,{}),{opening:'90.00',closing:'100.0001',currency:'KWD',basis:'single_running_balance'});
 const noBalances=rows.map(row=>({...row,running_balance:null}));
 assert.equal(evidence.calculatedStatementBalances(noBalances,2,{}),null);
 assert.deepEqual(evidence.calculatedStatementBalances(noBalances,2,{closing_balance:'99.00'}),{opening:'90.00',closing:'99.00',currency:'KWD',basis:'statement_endpoint'});
 const large=[{statement_sequence:1,transaction_date:'2026-11-01',running_balance:'-9999999999999999.9998',amount:'0.0001',direction:'credit',currency:'CLF'}];
 assert.deepEqual(evidence.calculatedStatementBalances(large,1,{}),{opening:'-9999999999999999.9999',closing:'-9999999999999999.9998',currency:'CLF',basis:'single_running_balance'});
 assert.equal(evidence.calculatedStatementBalances([rows[0],{...sparse[1],transaction_date:rows[0].transaction_date}],2,{}),null);
 assert.equal(evidence.calculatedStatementBalances(sparse,2,{closing_balance:'99.01'}),null);
 assert.equal(evidence.calculatedStatementBalances(sparse,2,{opening_check:'ambiguous',opening_balance_check:'ambiguous'}),null);
 assert.equal(evidence.calculatedStatementBalances(sparse,2,{currency:'XXX'}),null);
 assert.equal(evidence.statementBalanceEvidence({opening_check:'matched'}).opening_balance_check,'matched');
 assert.equal(evidence.statementBalanceEvidence({balance_reconciliation:{printed_order:'ascending',opening:'1.0001',closing:'2.0001'}}).opening_balance,'1.0001');
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const Card=load('app/statements/[id]/StatementBalanceCard.tsx').default;
 const rendered=renderToStaticMarkup(React.createElement(Card,{evidence:{verification:'model_extracted',currency:'KWD',closing_balance:'99.0000',closing_balance_source:'statement_label_model'},calculated:{opening:'90.0000',closing:'99.0000',currency:'KWD',basis:'statement_endpoint'},advisory:''}));
 assert.match(rendered,/Opening balance/);assert.match(rendered,/KWD 90.0000/);assert.match(rendered,/KWD 99.0000/);assert.match(rendered,/not independently verified/);assert.match(rendered,/Read by AI from the statement/);
 const aiSummary=renderToStaticMarkup(React.createElement(Card,{evidence:{verification:'model_extracted',currency:'KWD',opening_balance:'0.0000',opening_balance_source:'statement_summary_model',opening_balance_check:'unverifiable',closing_balance:'99.1234',closing_balance_source:'statement_summary_model',closing_balance_check:'unverifiable'},calculated:null,advisory:''}));
 assert.match(aiSummary,/KWD 0.0000/);assert.match(aiSummary,/KWD 99.1234/);assert.match(aiSummary,/Interpreted by AI/);assert.doesNotMatch(aiSummary,/Not enough evidence to verify/);
 const absent=renderToStaticMarkup(React.createElement(Card,{evidence:{},calculated:null,advisory:'No consistent evidence'}));assert.match(absent,/Not available/);assert.doesNotMatch(absent,/KWD/);
 let calls=[];const s={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},rpc:async(name,args)=>{calls.push([name,args]);return {data:'transaction'}}};
 const POST=load('app/api/statement-review-row/route.ts',s).POST;
 const body={documentId:'11111111-1111-4111-8111-111111111111',sequence:1,date:'2026-10-13',direction:null,confirmColumns:false,reason:'Verified against the paper statement'};
 const request=patch=>new Request('https://bankverto.test/api/statement-review-row',{method:'POST',body:JSON.stringify({...body,...patch})});
 for(const patch of [{documentId:'foreign'},{sequence:0},{sequence:1.5},{reason:'short'},{date:'2026-02-30'},{date:'1700-01-01'},{direction:'guess'},{confirmColumns:undefined}])assert.equal((await POST(request(patch))).status,400);
 assert.equal(calls.length,0);
 assert.equal(afterTasks.length,0);
 assert.equal((await POST(request({amount:'0.01',running_balance:'999',workspaceId:'foreign'}))).status,200);
 assert.equal(afterTasks.length,1);
 await afterTasks.shift()();
 assert.deepEqual(enrichment,[body.documentId]);
 assert.deepEqual(Object.keys(calls[0][1]).sort(),['p_document_id','p_sequence','p_date','p_direction','p_confirm_columns','p_reason'].sort());
 s.auth.getUser=async()=>({data:{user:null}});assert.equal((await POST(request({}))).status,401);
 // Completed sources are only accessible during bounded pending review, under document RLS.
 s.auth.getUser=async()=>({data:{user:{id:'owner'}}});let storageCalls=0;
 s.storage={from:()=>({createSignedUrl:async()=>{storageCalls++;return {data:{signedUrl:'https://bankverto.test/private'}}}})};
 let doc={status:'completed',storage_path:'private/source',statement_metadata:{review_pending_rows:[{statement_sequence:1}],review_source_expires_at:'2999-01-01T00:00:00Z'}};
 s.from=()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:doc})});
 const GET=load('app/api/documents/[id]/route.ts',s).GET;
 const params={params:Promise.resolve({id:body.documentId})};
 assert.equal((await GET(new Request('https://bankverto.test'),params)).status,302);assert.equal(storageCalls,1);
 doc.statement_metadata.review_source_expires_at='2000-01-01';assert.equal((await GET(new Request('https://bankverto.test'),params)).status,410);
 doc.source_retention_hold=true;assert.equal((await GET(new Request('https://bankverto.test'),params)).status,302);
 doc.source_deleted_at='2026-10-13';assert.equal((await GET(new Request('https://bankverto.test'),params)).status,410);
 console.log('PASS inferred provenance, current missing checks, review route validation, financial-field isolation, source review expiry');
})().catch(e=>{console.error(e);process.exit(1)});
