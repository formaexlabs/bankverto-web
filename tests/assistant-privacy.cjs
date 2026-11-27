const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,overrides={}){const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports}
(async()=>{
 let signedIn=true,calls=0,rpcs=0,processingReady=true,lastPayload;
 const {answerMoneyAssistant}=await import('../lib/processing/workers-ai.mjs');
 const summary={currency:'INR',currencies:['INR'],count:2,inflow:'100.00',outflow:'20.00',spending:'20.00',net_movement:'80.00',categories:[]};
 const db={auth:{getUser:async()=>({data:{user:signedIn?{id:'user'}:null}})},from:table=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:table==='workspaces'?{id:'own-workspace'}:{transaction_date:'2026-10-10'}}),then(resolve){resolve({data:table==='financial_accounts'?[{account_type:'bank',currency:'INR',active:true}]:[{kind:'goal',currency:'INR',current_amount:'10'}],error:null})}};return q},rpc:async(name)=>{rpcs++;return {data:name==='personal_analytics'?summary:name==='personal_budget_planning'?[{category_name:'Food',monthly_limit:'50',spent:'20',remaining:'30',currency:'INR',name:'private-budget'}]:name==='get_personal_recurring_insights'?[{merchant_name:'private-recurring-merchant',currency:'INR',latest_amount:'8',previous_amount:'7',interval_days:30}]:true,error:null}}};
 const route=compile('app/api/assistant/route.ts',{'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/legal-policy':compile('lib/legal-policy.ts'),'@/lib/india':compile('lib/india.ts'),'@/lib/assistant-reply':compile('lib/assistant-reply.ts'),'@/lib/budget-template':compile('lib/budget-template.ts'),'@/lib/processing-readiness':{processingReadiness:async()=>({ready:processingReady})},'@/lib/processing/workers-ai.mjs':{answerMoneyAssistant:(q,c,signal)=>answerMoneyAssistant(q,c,signal,processingReady?{BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-token'}:{})}});
 const {suggestBudgetLimits}=compile('lib/budget-template.ts');
 const budgetSummary={...summary,months:[{key:'2026-09',count:2},{key:'2026-10',count:2}],categories:[{name:'Groceries',amount:'101.0150'}]};
 const categories=[{id:'groceries',name:'Groceries',kind:'expense'}];
 assert.deepEqual(suggestBudgetLimits([budgetSummary],categories,['2026-09','2026-10']),[
  {name:'Groceries',categoryId:'groceries',monthlyLimit:'50.51',currency:'INR'},
 ]);
 assert.deepEqual(suggestBudgetLimits([budgetSummary],categories,['2026-08','2026-09']),[]);
 assert.deepEqual(suggestBudgetLimits([budgetSummary],[...categories,{...categories[0],id:'ambiguous'}],['2026-09','2026-10']),[]);
 const savedFetch=global.fetch;
 const req=body=>new Request('https://example.test/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'What is my cash flow?',...body})});
 try{
  global.fetch=async(url,init)=>{calls++;lastPayload=JSON.parse(init.body);return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:'AI summary'}}]}})};
  processingReady=true;
  const local=await route.POST(req({}));assert.equal(local.body.provider,'deterministic');assert.equal(local.body.aiStatus,'not_requested');assert.equal(calls,0,'default summary never sends financial information to provider');
  for(const body of [{useAI:true},{useAI:true,aiNoticeVersion:'old'},{useAI:'true'}]){const before=rpcs;assert.equal((await route.POST(req(body))).status,400);assert.equal(rpcs,before,'invalid choice is rejected before reading financial records');assert.equal(calls,0)}
  processingReady=false;
  const pending=await route.POST(req({useAI:true,aiNoticeVersion:'2026-11-27-cloudflare-2'}));assert.equal(pending.body.provider,'deterministic');assert.equal(pending.body.aiStatus,'provider_unavailable');assert.equal(calls,0,'explicit AI choice cannot send data before provider configuration');
  processingReady=true;
  const ai=await route.POST(req({useAI:true,aiNoticeVersion:'2026-11-27-cloudflare-2'}));assert.equal(ai.body.provider,'cloudflare_workers_ai');assert.equal(calls,1);const input=JSON.parse(lastPayload.messages.at(-1).content);assert.equal(input.context.budgets[0].category,'Food');assert.equal(input.context.recurring[0].series,1);assert(!JSON.stringify(input).includes('private-recurring-merchant'));assert(!JSON.stringify(input).includes('private-budget'));
  global.fetch=async()=>{calls++;throw Error('unavailable')};assert.equal((await route.POST(req({useAI:true,aiNoticeVersion:'2026-11-27-cloudflare-2'}))).body.provider,'deterministic','provider failures preserve calculated summary');
  signedIn=false;const beforeCalls=calls;assert.equal((await route.POST(req({useAI:true,aiNoticeVersion:'2026-11-27-cloudflare-2'}))).status,401);assert.equal(calls,beforeCalls);
  const availability=compile('app/api/processing-readiness/route.ts',{'@/lib/legal-policy':compile('lib/legal-policy.ts'),'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},'@/lib/supabase/server':{createClient:async()=>db},'@/lib/processing-readiness':{processingReadiness:async()=>({ready:processingReady})}});
  assert.equal((await availability.GET()).status,401);
  signedIn=true;processingReady=false;assert.equal((await availability.GET()).body.ready,false);processingReady=true;assert.equal((await availability.GET()).body.ready,true);
  console.log('PASS default local summaries, specific consent, provider configuration, authentication and recovery');
 }finally{global.fetch=savedFetch}
})().catch(e=>{console.error(e);process.exitCode=1});
