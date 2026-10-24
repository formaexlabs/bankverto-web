const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function compile(file,mocks={}){const m=new Module(file,module);m.filename=file;m.paths=module.paths;const original=m.require.bind(m);m.require=name=>Object.hasOwn(mocks,name)?mocks[name]:original(name);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports;}
const component=compile('app/statements/[id]/StatementProcessing.tsx',{
 'next/link':{default:'a'},'next/navigation':{useRouter:()=>({refresh(){}})},
 '../../components/ProcessingStatus':{default:()=>null},
 '@/lib/processing-errors':compile('lib/processing-errors.ts'),
 '@/lib/statement-auto-recovery':{autoRecoveryStorageKey:()=>'',canAutoResumeJob:()=>false},
 '@/lib/visible-polling':{startVisiblePolling:()=>()=>{}},
}).default;
for(const code of ['empty_transaction_table','no_transactions_detected','incomplete_table_row','incomplete_structured_extraction']){
 const html=renderToStaticMarkup(React.createElement(component,{job:{id:'test-job',status:'failed',stage:'failed',attempts:1,error_code:code},documentStatus:'failed',canProcess:true,uploadHref:'/upload'}));
 assert(html.includes('Statement extraction could not finish'),code+' explains the extraction failure');
 assert(html.includes('Retry extraction'),code+' offers a retry');
 assert(!html.includes('Start processing'),code+' must not imply processing never started');
}
console.log('PASS extraction failures render the failed-extraction title and Retry extraction action');
