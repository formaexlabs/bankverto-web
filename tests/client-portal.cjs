// Server-render regression: query the real sortable table and never disguise failed reads as empty data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const workspace='11111111-1111-4111-8111-111111111111',clientId='22222222-2222-4222-8222-222222222222';
let failure='',signedIn=true,linked=true,entitled=true,total=51,docs=[{id:'statement',original_filename:'Synthetic.pdf',status:'awaiting_input',created_at:'2026-10-01'}],calls=[];
const Link=()=>null,ExportControls=()=>null,AccessPanel=()=>null;
function builder(table){
 calls.push(['from',table]);
 const q={};
 for(const method of ['select','eq','not','order','limit','range'])q[method]=(...args)=>{calls.push([table,method,...args]);return q};
 q.maybeSingle=async()=>table==='workspace_members'
  ?{data:linked?{workspace_id:workspace,client_id:clientId}:null,error:failure==='membership'?{code:'unavailable'}:null}
  :{data:failure==='missing-client'?null:{id:clientId,name:'Synthetic Client',status:'active'},error:failure==='client'?{code:'unavailable'}:null};
 q.then=(resolve,reject)=>Promise.resolve({data:docs,count:total,error:failure==='documents'?{code:'42703'}:null}).then(resolve,reject);
 return q;
}
const file='app/(app)/ca/portal/page.tsx',m=new Module(file,module);m.filename=file;m.paths=module.paths;
const original=m.require.bind(m);
m.require=name=>({
 'next/link':{default:Link},'next/headers':{cookies:async()=>({get:()=>({value:workspace})})},
 '@/app/components/TableFrame':{default:()=>null},'@/app/components/PageHeader':{default:()=>null},
 '@/lib/display-date':{formatDate:date=>date},'../../../components/ExportControls':{default:ExportControls},
 '../../../components/AccessPanel':{default:AccessPanel},
 '@/lib/supabase/server':{createClient:async()=>({
  auth:{getUser:async()=>({data:{user:signedIn?{id:'synthetic-user'}:null},error:failure==='auth'?{code:'unavailable'}:null})},
  from:builder,rpc:async()=>({data:entitled,error:failure==='access'?{code:'unavailable'}:null})
 })}
}[name]||original(name));
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
function elements(value,found=[]){
 if(Array.isArray(value))value.forEach(x=>elements(x,found));
 else if(value&&typeof value==='object'&&value.props){
  found.push(value);
  if(typeof value.type==='function'&&value.type.name==='PortalUnavailable')elements(value.type(value.props),found);
  elements(value.props.children,found);
 }
 return found;
}
const render=async(query={})=>{calls=[];return elements(await m.exports.default({searchParams:Promise.resolve(query)}))};
(async()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const controlsFile='app/components/ExportControls.tsx',controls=new Module(controlsFile,module);
 controls.filename=controlsFile;controls.paths=module.paths;
 const controlsRequire=controls.require.bind(controls);
 controls.require=name=>({
  './AccountingExport':{default:()=>React.createElement('button',null,'Tally action')},
  './ScheduledExportControls':{default:()=>React.createElement('button',null,'Schedule action')},
  './ExportDialog':{default:({children})=>React.createElement('section',null,children)},
  '@/lib/exports/polling':{waitForExportPoll:async()=>{}}
 }[name]||controlsRequire(name));
 controls._compile(ts.transpileModule(fs.readFileSync(controlsFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,controlsFile);
 for(const managerTools of [false,true]){
  const html=renderToStaticMarkup(React.createElement(controls.exports.default,{workspaceId:workspace,clientId,managerTools}));
  assert(html.includes('Download export'),'manual exports remain available');
  assert.equal(html.includes('Schedule action'),managerTools,'only managers are offered scheduling');
  assert.equal(html.includes('Tally action'),managerTools,'only managers are offered accounting exports');
 }
 let tree=await render({workspaceId:workspace});
 assert(calls.some(x=>x[0]==='documents'&&x[1]==='select'&&x[2].includes('client_documents!inner(client_id)')&&x[3].count==='exact'));
 for(const [key,value] of [['workspace_id',workspace],['client_documents.client_id',clientId]])
  assert(calls.some(x=>x[0]==='documents'&&x[1]==='eq'&&x[2]===key&&x[3]===value),'document scope '+key);
 assert.deepEqual(calls.filter(x=>x[0]==='documents'&&x[1]==='order').map(x=>x[2]),['created_at','id']);
 assert(!calls.some(x=>x[0]==='from'&&x[1]==='client_documents'),'link table has no created_at column');
 assert(calls.some(x=>x[1]==='range'&&x[2]===0&&x[3]===49));
 assert(tree.some(x=>x.props.href===`/ca/documents/statement?workspaceId=${workspace}`));
 assert.equal(tree.find(x=>x.type===ExportControls).props.managerTools,false,'client portal hides manager-only exports');
 assert(tree.some(x=>x.props.className==='metric'&&x.props.children===51),'count is all matching documents, not the first 50');
 assert(tree.some(x=>x.props.href===`/ca/portal?workspaceId=${workspace}&page=2`));
 await render({page:'2'});
 assert(calls.some(x=>x[1]==='range'&&x[2]===50&&x[3]===99));
 for(const page of ['-1','abc','Infinity','9007199254740992']){
  await render({page});assert(calls.some(x=>x[1]==='range'&&x[2]===0&&x[3]===49));
 }
 for(failure of ['auth','membership','access','client','documents','missing-client']){
  tree=await render();
  assert(tree.some(x=>x.props.role==='alert'),failure+' must be a visible failure');
  assert(!tree.some(x=>x.type===ExportControls),failure+' must not show exports or a false empty result');
 }
 failure='';docs=[];total=0;tree=await render();
 assert(tree.some(x=>typeof x.props.children==='string'&&x.props.children.startsWith('No documents yet.')));
 total=51;tree=await render({page:'3'});
 assert(tree.some(x=>typeof x.props.children==='string'&&x.props.children.startsWith('No documents on this page.')));
 linked=false;await render();assert(!calls.some(x=>x[0]==='from'&&x[1]==='documents'));
 linked=true;entitled=false;tree=await render();assert(tree.some(x=>x.type===AccessPanel));assert(!calls.some(x=>x[0]==='from'&&x[1]==='documents'));
 signedIn=false;await render();assert.equal(calls.length,0);
 console.log('PASS client portal scope, sortable columns, exact count, pagination, failed reads and access gates');
})().catch(error=>{console.error(error);process.exitCode=1});
