const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(path,imports){const m=new Module(path,module);m.paths=module.paths;const original=m.require.bind(m);m.require=name=>name in imports?imports[name]:name.endsWith('.module.css')?{default:{}}:original(name);m._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,path);return m.exports;}
const filters=compile('lib/transaction-filters.ts',{});
function text(node){if(Array.isArray(node))return node.map(text).join(' ');if(node&&typeof node==='object')return text(node.props?.children);return node==null?'':String(node)}
async function verify(path,params,expectedError){
 const calls=[];const qb={count:0,data:[],select(){return this},eq(){return this},in(){return this},order(){return this}};
 const client={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},from:()=>qb,rpc:async(name,args)=>{if(name==='ensure_personal_workspace')return{data:'workspace'};if(name==='has_plan_feature')return{data:true};calls.push(args);return{data:{currency:'XXX',currencies:[],count:0,credits:0,debits:0,months:[],categories:[],merchants:[]}}}};
 const component=()=>null;const imports={
  '@/lib/transaction-filters':filters,'@/lib/supabase/server':{createClient:async()=>client},'@/lib/decimal-format':{formatCurrencyDecimal:()=>'',formatCurrencyDisplay:()=>'',sumDecimals:()=>''},
  '@/app/components/FilterPanel':{default:component},'@/app/components/TableFrame':{default:component},'@/app/components/PageHeader':{default:component},'@/app/components/IndiaPeriodLinks':{default:component},'next/link':{default:component},
  '../../components/AppNav':{default:component},'../../components/AccessPanel':{PersonalReportAccess:component},'../../components/ExportControls':{default:component},
  './AnalyticsAccountSelect':{default:component},'./ReportActions':{default:component},'@/lib/personal-report':{loadPersonalReport:async (_s,_u,_w,scope)=>{calls.push({p_from:scope.from||null,p_to:scope.to||null});return {analytics:{currency:'XXX',currencies:[],count:0,credits:0,debits:0,months:[],categories:[],merchants:[],inflow:'0',outflow:'0',spending:'0',net_movement:'0'},sourceCounts:[0,0,0,0,0],sections:[]}}}
 };
 const page=compile(path,imports).default;
 const result=await page({searchParams:Promise.resolve(params)});
 if(expectedError){assert.equal(calls.length,0,'invalid date scope must not reach analytics RPC');assert.match(text(result),expectedError)}
 else{assert.equal(calls.length,1);assert.equal(calls[0].p_from,params.from||null);assert.equal(calls[0].p_to,params.to||null)}
}
async function verifyCaDetail(){
 const workspaceId='00000000-0000-4000-8000-000000000001',clientId='00000000-0000-4000-8000-000000000002';
 const calls=[];let access=true,role='owner';
 const report={cashFlow:[{month:'2026-11',currency:'INR',inflow:'2.34',outflow:'1.00',net:'1.34',transactionCount:2,reviewCount:1}],invoiceAging:[]};
 const client={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},rpc:async(name,args)=>{
  if(name==='get_user_ca_workspaces')return{data:[{workspace_id:workspaceId,role}]};
  if(name==='has_plan_feature')return{data:access};
  calls.push({name,args});return {data:{count:2,inflow:'2.34',outflow:'1.00',reviewCount:1,rows:[{id:'record',documentId:'source',date:'2026-11-02',amount:'1.00',direction:'debit',counterparty:'Synthetic counterparty',sequence:1,unreviewed:true}]}};
 }};
 const component=()=>null;
 const page=compile('app/(app)/ca/reports/FinancialReport.tsx',{
  'next/link':{default:'link'},'next/headers':{cookies:async()=>({get:()=>undefined})},
  '@/app/components/PageHeader':{default:component},'@/app/components/TableFrame':{default:component},'@/app/components/FeatureAccess':{default:component},
  '@/lib/supabase/server':{createClient:async()=>client},'@/lib/ca-financial-report':{getCAFinancialReport:async()=>report,reportPeriod:(from,to)=>({from,to})},
  '@/lib/decimal-format':{formatCurrencyDisplay:v=>v},'@/lib/workflow-context':{UUID:/^[0-9a-f-]{36}$/},
 }).default;
 const query={workspaceId,clientId,from:'2026-11-01',to:'2026-11-30',month:'2026-11',currency:'INR'};
 const result=await page({query});
 assert.match(text(result),/Synthetic counterparty/);
 assert.deepEqual(calls.pop(),{name:'get_ca_bank_activity_drilldown',args:{p_workspace:workspaceId,p_client:clientId,p_from:query.from,p_to:query.to,p_month:'2026-11',p_currency:'INR',p_page:1}});
 await page({query:{...query,currency:'USD'}});assert.equal(calls.length,0,'unknown report bucket cannot trigger detail read');
 access=false;await page({query});assert.equal(calls.length,0,'plan gate');
 access=true;role='user';await page({query});assert.equal(calls.length,0,'manager gate');
}
(async()=>{for(const path of ['app/(app)/analytics/AnalyticsView.tsx','app/(app)/reports/ReportsView.tsx']){
 for(const value of ['2026-02-29','2026-04-31','bad-date'])await verify(path,{from:value},/valid calendar dates/);
 await verify(path,{from:'2026-10-20',to:'2026-10-19'},/start date/);
 await verify(path,{from:'2024-02-29',to:'2024-03-01'});
 await verify(path,{});await verify(path,{to:'2026-10-20'});
}await verifyCaDetail();console.log('PASS actual Analytics/Reports and CA drilldown reject invalid/reversed dates before RPC and preserve valid leap/open/default ranges')})().catch(e=>{console.error(e);process.exitCode=1});
