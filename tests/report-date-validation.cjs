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
  './AnalyticsAccountSelect':{default:component}
 };
 const page=compile(path,imports).default;
 const result=await page({searchParams:Promise.resolve(params)});
 if(expectedError){assert.equal(calls.length,0,'invalid date scope must not reach analytics RPC');assert.match(text(result),expectedError)}
 else{assert.equal(calls.length,1);assert.equal(calls[0].p_from,params.from||null);assert.equal(calls[0].p_to,params.to||null)}
}
(async()=>{for(const path of ['app/(app)/analytics/AnalyticsView.tsx','app/(app)/reports/page.tsx']){
 for(const value of ['2026-02-29','2026-04-31','bad-date'])await verify(path,{from:value},/valid calendar dates/);
 await verify(path,{from:'2026-10-20',to:'2026-10-19'},/start date/);
 await verify(path,{from:'2024-02-29',to:'2024-03-01'});
 await verify(path,{});await verify(path,{to:'2026-10-20'});
}console.log('PASS actual Analytics/Reports reject invalid/reversed dates before RPC and preserve valid leap/open/default ranges')})().catch(e=>{console.error(e);process.exitCode=1});
