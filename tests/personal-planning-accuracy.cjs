const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const parse=path=>{
 const src=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(src.parseDiagnostics.length,0,path+' TSX parse errors: '+src.parseDiagnostics.map(x=>x.messageText).join('; '));
};
for(const path of ['app/(app)/subscriptions/SubscriptionsView.tsx','app/(app)/budgets/BudgetsView.tsx','app/api/budgets/route.ts','lib/subscription-estimates.ts'])parse(path);

const helper='lib/subscription-estimates.ts';
const moduleObject=new Module(helper,module);
moduleObject.filename=helper;
moduleObject.paths=module.paths;
moduleObject._compile(ts.transpileModule(read(helper),{compilerOptions:{
 module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
}}).outputText,helper);
const {nextObservedSubscriptionDate}=moduleObject.exports;
const value=(last,interval,today)=>nextObservedSubscriptionDate(last,interval,today)?.toISOString().slice(0,10)??null;
assert.equal(value('2026-11-01','30','2026-11-23'),'2026-12-01','recent monthly payment projects forward');
assert.equal(value('2026-10-24','30','2026-11-23'),'2026-11-23','a charge estimated today is not in the past');
assert.equal(value('2026-10-01','30','2026-11-23'),'2026-11-30','one missed observed cycle is advanced');
assert.equal(value('2026-07-01','30','2026-11-23'),null,'stale subscriptions must not be presented as upcoming');
assert.equal(value('2026-11-24','30','2026-11-23'),null,'future source dates are not observed history');
assert.equal(value('2026-02-30','30','2026-11-23'),null,'impossible date must not be normalized');
assert.equal(value('2024-02-29','1','2024-03-01'),'2024-03-01','leap days are handled in UTC');
for(const input of [null,'0','-1','NaN','Infinity','401']){
 assert.equal(value('2026-11-01',input,'2026-11-23'),null,'invalid interval '+input+' must not be forecast');
}
assert.equal(value('2026-11-01','30','2026-11-31'),null,'invalid reference day must not project');

const subscriptions=read('app/(app)/subscriptions/SubscriptionsView.tsx');
assert(subscriptions.includes('nextObservedSubscriptionDate(x.latest_date,x.interval_days,today)'),
 'The calendar must use bounded forward estimates instead of a past nextDate');
assert(subscriptions.includes('error?<section className="analytics-empty" role="alert">'),
 'A failed insight query must show an explicit unavailable state');
assert(!subscriptions.includes('!error&&insights.length===0?'),
 'Unavailable insight data must not fall through to zero subscription counts');
assert(subscriptions.includes('calendarAccess===false&&!calendarError'),
 'Unknown plan feature access may not be represented as a Free/Plus upsell');
assert(subscriptions.includes('priceError&&<p role="status"'),
 'Price-change query failures must be disclosed');
assert(subscriptions.includes('not scheduled or confirmed future charges'),
 'Estimated calendar must not promise a future debit');

const budgets=read('app/(app)/budgets/BudgetsView.tsx');
const api=read('app/api/budgets/route.ts');
assert(budgets.includes('setDataReady(true)')&&budgets.includes('setDataReady(false)'),
 'Budget creation must wait for verified budget, category and entitlement data');
assert(budgets.includes('saving||loading||!dataReady'),
 'Prevent creation when initial budgeting data has not loaded');
assert(!budgets.includes('current.spend.push'),
 'Overlapping budget envelopes cannot be summed into actual spending');
assert(!budgets.includes('formatCurrencyDecimal(total.spent'),
 'Do not show misleading sum of overlapping budget spending');
assert(budgets.includes('Combined limits, not unique spending'),
 'Budget planning totals must clearly distinguish allocations from cash-flow spending');
assert(budgets.includes('categories.filter(c=>c.kind==="expense")'),
 'Only expense categories can be selected for spending budgets');
assert(api.includes('if(featureError||categoryError)'),
 'An unknown budget plan/category state must not be reported as a Free plan');
assert(api.includes('if(!category||category.kind!=="expense")'),
 'A tampered category ID must not create a non-spending budget');
assert(api.includes('s.rpc("ensure_personal_workspace")'),
 'Budget requests must resolve the signed-in user’s Personal workspace');

console.log('PASS subscriptions calendar correctness, unavailable insights, non-overlapping budget summaries and spending category gates');
