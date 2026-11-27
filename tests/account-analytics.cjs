const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(path,imports){const m=new Module(path,module);m.paths=module.paths;const original=m.require.bind(m);m.require=name=>name in imports?imports[name]:name==='@/app/components/WorkspaceTasks.module.css'?{default:{}}:original(name);m._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,path);return m.exports;}
function nodes(tree){const list=[];function visit(node){if(!node||typeof node!=='object')return;if(Array.isArray(node))return node.forEach(visit);list.push(node);visit(node.props?.children);}visit(tree);return list;}
const accountId='00000000-0000-4000-8000-000000000001',foreign='00000000-0000-4000-8000-000000000002';
const component=()=>null;
(async()=>{
 const calls=[],filters=[];let accountError=null,withRank=false;
 const query={data:[{id:accountId,name:'Everyday account',active:true}],select(){return this},eq(key,value){filters.push([key,value]);return this},order(){return this},get error(){return accountError}};
 const client={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},from:()=>query,rpc:async(name,args)=>{
  if(name==='ensure_personal_workspace')return {data:'personal-workspace'};
  if(name==='has_plan_feature')return {data:true};
  calls.push({name,args});
  if(name==='get_personal_spending_drilldown')return {data:{count:1,amount:'12.34',rows:[{id:'test',date:'2026-01-02',amount:'12.34',merchant:'Synthetic counterparty',category:'Food',event_kind:'Spending',document_id:'test-doc'}]}};
  return {data:{currency:'INR',currencies:['INR'],count:withRank?1:0,credits:0,debits:withRank?1:0,months:[],categories:withRank?[{name:'Food',count:1,amount:'12.34'}]:[],merchants:withRank?[{name:'Synthetic counterparty',count:1,amount:'12.34'}]:[],advanced_analytics:withRank}};
 }};
 const imports={'@/app/components/FilterPanel':{default:component},'@/app/components/TableFrame':{default:component},'@/app/components/PageHeader':{default:component},'@/app/components/IndiaPeriodLinks':{default:'fy-links'},'./AnalyticsAccountSelect':{default:'account-select'},'next/link':{default:'link'},'@/lib/supabase/server':{createClient:async()=>client},'@/lib/decimal-format':{formatCurrencyDisplay:()=>'',sumDecimals:()=>''},'@/lib/transaction-filters':compile('lib/transaction-filters.ts',{})};
 const page=compile('app/(app)/analytics/AnalyticsView.tsx',imports).default;
 const render=params=>page({searchParams:Promise.resolve(params)});
 let tree=await render({accountId,from:'2026-01-01',to:'2026-12-31',currency:'INR'});
 assert.deepEqual(calls.pop(),{name:'personal_analytics_for_account',args:{p_account_id:accountId,p_from:'2026-01-01',p_to:'2026-12-31',p_currency:'INR'}});
 assert(filters.some(([key,value])=>key==='workspace_id'&&value==='personal-workspace'),'account options are workspace-scoped');
 assert.equal(nodes(tree).find(n=>n.type==='account-select').props.accountId,accountId);
 assert.equal(nodes(tree).find(n=>n.type==='fy-links').props.accountId,accountId);
 assert(nodes(tree).some(n=>n.type==='link'&&n.props.href==='/analytics?accountId='+accountId),'date reset retains account scope');
 assert(nodes(tree).some(n=>n.type==='h2'&&n.props.children==='No transactions for this account in this range.'));
 assert(nodes(tree).some(n=>n.type==='link'&&n.props.children==='Workspace financial report'),'workspace reports must not masquerade as account reports');
 await render({});assert.equal(calls.pop().name,'personal_analytics');
 for(const invalid of ['malformed',foreign]){await render({accountId:invalid});assert.equal(calls.length,0,'invalid or inaccessible accounts must never fall back to consolidated analytics');}
 accountError={message:'unavailable'};await render({accountId});assert.equal(calls.length,0);accountError=null;
 withRank=true;calls.length=0;
 tree=await render({accountId,from:'2026-01-01',to:'2026-12-31',currency:'INR',detail:'merchant',rank:'1'});
 assert.deepEqual(calls.pop(),{name:'get_personal_spending_drilldown',args:{p_account_id:accountId,p_from:'2026-01-01',p_to:'2026-12-31',p_currency:'INR',p_kind:'merchant',p_name:'Synthetic counterparty',p_page:1}});
 const detailLinks=nodes(tree).filter(n=>n.type==='link'&&String(n.props.href).includes('detail='));
 assert.equal(detailLinks.length,2);assert(detailLinks.every(n=>!n.props.href.includes('Synthetic')&&n.props.href.includes('accountId=')));
 assert(nodes(tree).some(n=>n.type==='link'&&n.props.href==='/statements/test-doc'));
 calls.length=0;withRank=false;
 await render({detail:'merchant',rank:'1'});assert(!calls.some(c=>c.name==='get_personal_spending_drilldown'));
 const pushed=[];
 const select=compile('app/(app)/analytics/AnalyticsAccountSelect.tsx',{'next/navigation':{useRouter:()=>({push:url=>pushed.push(url)})}}).default({accounts:query.data,accountId:'',from:'2026-01-01',to:'2026-12-31'});
 const input=nodes(select).find(n=>n.type==='select');assert.equal(input.props.name,'accountId');input.props.onChange({target:{value:accountId}});
 const url=new URL(pushed.pop(),'https://example.test');assert.equal(url.searchParams.get('accountId'),accountId);assert.equal(url.searchParams.get('from'),'2026-01-01');assert.equal(url.searchParams.get('to'),'2026-12-31');assert(!url.searchParams.has('currency'),'switching accounts resets a possibly unrelated source currency');
 input.props.onChange({target:{value:''}});assert(!new URL(pushed.pop(),'https://example.test').searchParams.has('accountId'));
 const years=compile('app/components/IndiaPeriodLinks.tsx',{'next/link':{default:'link'},'@/lib/india':{indiaFinancialYearStart:()=>2026,indiaFinancialYearRange:y=>({from:y+'-04-01',to:(y+1)+'-03-31',label:'FY '+y})}}).default({path:'/analytics',currency:'INR',accountId});
 for(const link of nodes(years).filter(n=>n.type==='link'))assert.equal(new URL(link.props.href,'https://example.test').searchParams.get('accountId'),accountId);
 console.log('PASS account selector navigation, account/date/currency propagation, FY/reset links, workspace report labeling and fail-closed page access');
})().catch(error=>{console.error(error);process.exitCode=1});
