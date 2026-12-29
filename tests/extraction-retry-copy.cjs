const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function compile(file,mocks={}){const m=new Module(file,module);m.filename=file;m.paths=module.paths;const original=m.require.bind(m);m.require=name=>Object.hasOwn(mocks,name)?mocks[name]:original(name);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports;}
const component=compile('app/(app)/statements/[id]/StatementProcessing.tsx',{
 '@/lib/statement-languages':compile('lib/statement-languages.ts'),
 '@/lib/statement-currencies':compile('lib/statement-currencies.ts',{'../processing/native/statement_parser/native/iso4217_minor_units.json':{default:require('../processing/native/statement_parser/native/iso4217_minor_units.json')}}),
 'next/link':{default:'a'},'next/navigation':{useRouter:()=>({refresh(){}})},
 '../../../components/ProcessingStatus':{default:()=>null},
 './SemanticEnrichmentStatus':{__esModule:true,default:()=>null},
 '../../../components/PartialDateCompletion':{__esModule:true,default:()=>null},'../../../components/FormatSupportUpload':{default:()=>null},
 '@/lib/processing-errors':compile('lib/processing-errors.ts'),
 '@/lib/processing-telemetry':compile('lib/processing-telemetry.ts'),
 '@/lib/browser-clock':{useBrowserClock:()=>null},
 '@/lib/visible-polling':{startVisiblePolling:()=>()=>{}},
 '@/lib/abort-signal':compile('lib/abort-signal.ts'),
}).default;
for(const code of ['empty_transaction_table','incomplete_table_row','incomplete_structured_extraction']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'failed',attempts:1,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Statement extraction could not finish'),code+' explains the extraction failure');
 assert(html.includes('Retry extraction'),code+' offers a retry');
 assert(!html.includes('Start processing'),code+' must not imply processing never started');
}
const passwordHtml=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'awaiting_input',stage:'awaiting_input',attempts:5,error_code:'password_required'},documentStatus:'awaiting_input',canProcess:true,uploadHref:'/upload'}));
assert(passwordHtml.includes('PDF password')&&passwordHtml.includes('Unlock and process'),'the password prompt remains usable at the worker retry boundary');
assert(!passwordHtml.includes('The retry limit has been reached'),'password input is not a failed extraction attempt');
const failedPasswordHtml=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'failed',attempts:1,error_code:'invalid_password'},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
assert(failedPasswordHtml.includes('PDF password')&&failedPasswordHtml.includes('Unlock and process'),'invalid_password renders password input even on failed status');
const expiredHtml=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'recovery_expired',attempts:5,error_code:'recovery_window_expired'},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
assert(expiredHtml.includes('File expired')&&expiredHtml.includes('Upload statement again'));
assert(!expiredHtml.includes('saved progress remain available')&&!expiredHtml.includes('Resume processing'),'expired recovery does not promise saved recovery progress or offer resume');
const passwordExpiredHtml=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'recovery_expired',attempts:5,error_code:'recovery_window_expired'},documentStatus:'failed',canProcess:true,uploadHref:'/upload',expiredFromErrorCode:'password_required'}));
assert(passwordExpiredHtml.includes('password-protected PDF expired')&&passwordExpiredHtml.includes('Upload statement again'));
const limitHtml=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'failed',attempts:1,error_code:'monthly_page_limit_reached'},documentStatus:'failed',canProcess:true,uploadHref:'/upload',upgradeHref:'/ca/upgrade?workspaceId=ws1',pageCount:12}));
assert(limitHtml.includes('Monthly page limit reached')&&limitHtml.includes('/ca/upgrade?workspaceId=ws1')&&!limitHtml.includes('Start processing'));
const ledgerHtml=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'failed',attempts:1,error_code:'ledger_write_failed'},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
assert(ledgerHtml.includes('couldn&#x27;t save your transactions')&&ledgerHtml.includes('Try again'));
for(const code of ['ambiguous_date_locale','ambiguous_amount_format','amount_direction_requires_review']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'review_required',attempts:5,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Confirm how to read this statement'),code+' has an actionable confirmation form');
 assert(html.includes('Statement language')&&html.includes('Decimal separator')&&html.includes('Meaning of positive amounts'));
 assert(html.includes('Polish')&&html.includes('positive_debit'));
 assert(!html.includes('The retry limit has been reached'),'a human confirmation can reuse the final bounded attempt');
 assert(html.includes('PDF password (if encrypted)'),'language confirmation can include an encrypted PDF password');
}
console.log('PASS extraction retry actions and password recovery at the worker retry boundary');
for(const status of ['queued','processing']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'queued-job',status,stage:'retrying',progress:35,attempts:3,error_code:'ai_provider_unavailable'},documentStatus:status,canProcess:true,uploadHref:'/upload'}));
 assert(!html.includes('Start processing')&&!html.includes('Ready for processing'),'automatic work must not offer a competing manual submission');
}
for(const code of ['ai_provider_unavailable','ai_provider_timeout','ai_provider_network_error']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'failed-provider',status:'failed',stage:'failed',progress:35,attempts:5,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Resume processing')&&!html.includes('The retry limit has been reached'));
 assert(!html.includes('names and categories could not be completed'),'provider failures can occur before enrichment');
}
console.log('PASS automatic queue work has no competing manual start; provider failures remain resumable');

for(const code of ['ambiguous_date_order','local_currency_review_required']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'confirmation',status:'failed',stage:'review_required',progress:35,attempts:5,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Date order')&&html.includes('Statement currency'));
 assert(html.includes('Confirm and resume')&&!html.includes('retry limit has been reached'));
}
const held=renderToStaticMarkup(React.createElement(component,{job:{id:'review',status:'failed',stage:'review_required',progress:35,attempts:1,error_code:'local_financial_review_required'},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
assert(held.includes('Source review needed')&&!held.includes('Start processing'));
assert(held.includes('Retry extraction'),'previous evidence failures can be manually retried');
assert(held.includes('could not verify the extracted transactions')&&held.includes('No transactions were finalized.'));
assert.equal(held.match(/local_financial_review_required/g)?.length,1,'show the internal code only once for support');
for(const code of ['layout_inference_rejected','layout_provider_request_rejected','layout_provider_configuration_error']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'old-layout',status:'failed',stage:'failed',progress:35,attempts:5,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Retry extraction')&&!html.includes('The retry limit has been reached'));
}

const empty = renderToStaticMarkup(React.createElement(component,{job:{id:'empty',status:'failed',stage:'failed',attempts:1,error_code:'no_transactions_detected'},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
assert(empty.includes('Retry extraction')&&empty.includes('The statement reader could not read any transaction rows'));
assert.equal(empty.match(/no_transactions_detected/g)?.length,1);

for(const code of ['source_checksum_mismatch','invalid_pdf_source','invalid_file_format','unsupported_document','partial_source_mismatch']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'replace-'+code,status:'failed',stage:'failed',attempts:1,error_code:code,error_message:'Upload a new copy.'},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Upload required'),code+' must show Upload required badge');
 assert(html.includes('Upload statement again'),code+' must offer Upload statement again');
 assert(!html.includes('>Paused<'),code+' must not show Paused');
 assert(!html.includes('Start processing'),code+' must not offer Start processing');
 assert(!html.includes(' — Upload a new copy.'),code+' technical details must not use em-dash');
}
for(const code of ['checkpoint_integrity_failed','checkpoint_schema_or_data_error']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'support-'+code,status:'failed',stage:'failed',attempts:1,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload',supportHref:'/support'}));
 assert(html.includes('Needs review'),code+' must show Needs review badge');
 assert(html.includes('Contact support')&&html.includes('/support'),code+' must route to Contact support');
 assert(!html.includes('>Paused<'),code+' must not show Paused');
 assert(!html.includes('Start processing'),code+' must not offer Start processing');
}
console.log('PASS non-retryable source replacement and checkpoint support errors never show Paused or Start processing');
