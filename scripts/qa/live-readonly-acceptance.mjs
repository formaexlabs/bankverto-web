// Local authorized operator only. No deployment, checkout, uploads or mutations.
import {chromium} from 'playwright';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {writeFileSync,existsSync} from 'node:fs';
if(process.env.CI||process.env.VERCEL||!stdin.isTTY)throw Error('Interactive local operator only');
const origin='https://bankverto.com';
const personal=[['/dashboard','Overview'],['/accounts','Financial accounts'],['/transactions','Transactions'],['/statements','Statements'],['/analytics','Analytics'],['/settings','Personal settings'],['/billing','Billing & usage'],['/upload','Upload statements'],['/assistant','Money Assistant'],['/budgets','Budgets'],['/subscriptions','Subscriptions'],['/reports',['Reports','Financial review report']],['/billing/upgrade','Personal Finance plans']];
const practice=[['/ca','Practice overview'],['/ca/clients','Clients'],['/ca/review','Transactions to review'],['/ca/reconciliation','Statement checks'],['/ca/invoices','Invoice matching'],['/ca/settings','CA workspace settings'],['/ca/billing','Billing and usage'],['/ca/documents','Client statements'],['/ca/upload','Upload client statements'],['/ca/ledger','Account mapping'],['/ca/rules','Saved rules'],['/ca/reports','Practice reports'],['/ca/audit','Activity history'],['/ca/billing/upgrade','CA plans']];
const widths=[390,768,1440],results=[];
const report='bankverto-live-readonly-qa.json';
if(existsSync(report))throw Error('Move the existing local QA report before starting another run.');
const expected=(personal.length+practice.length)*widths.length;
const io=createInterface({input:stdin,output:stdout});
let browser,context,page;
const pause=async message=>{if((await io.question(message+' Type READY to continue, or anything else to stop: ')).trim()!=='READY')throw Error('Operator stopped')};
const blockWrites=async route=>{if(!['GET','HEAD','OPTIONS'].includes(route.request().method()))return route.abort();return route.continue()};
async function inspect(routes,scope=''){
 await context.route('**/*',blockWrites);
 try{
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   for(const [path,heading] of routes){
    const checks={navigation:false,heading:false,workspaceLink:!scope,noOverflow:false,keyboard:false,noPageError:false,noServerError:false};
    let exceptions=0,serverErrors=0;
    const onError=()=>exceptions++;
    const onResponse=r=>{if(new URL(r.url()).origin===origin&&r.status()>=500)serverErrors++};
    page.on('pageerror',onError);page.on('response',onResponse);
    try{
     const url=new URL(path,origin);
     if(scope)url.searchParams.set('workspaceId',scope);
     const res=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
     const current=new URL(page.url());
     checks.navigation=Boolean(res?.ok()&&current.origin===origin&&current.pathname===path);
     const headings=Array.isArray(heading)?heading:[heading];
     const title=headings.map(name=>page.getByRole('heading',{level:1,name,exact:true})).reduce((a,b)=>a.or(b));
     await title.first().waitFor({state:'visible',timeout:10000});
     checks.heading=true;
     if(scope){
      const link=page.locator('.app-nav-main a[href^="/ca/clients?"]');
      await link.waitFor({state:'attached',timeout:10000});
      const href=await link.getAttribute('href');
      checks.workspaceLink=Boolean(href&&new URL(href,origin).searchParams.get('workspaceId')===scope);
     }
     await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
     checks.noOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2);
     await page.keyboard.press('Tab');
     checks.keyboard=await page.evaluate(()=>Boolean(document.activeElement&&document.activeElement!==document.body&&document.activeElement!==document.documentElement));
    }catch{/* Do not record exception messages, URLs, identifiers or financial data. */}
    finally{
     checks.noPageError=exceptions===0;checks.noServerError=serverErrors===0;
     page.off('pageerror',onError);page.off('response',onResponse);
     const passed=Object.values(checks).every(Boolean);
     results.push({path,width,passed,checks});
     console.log(passed?'PASS':'FAIL',path,width,Object.keys(checks).filter(k=>!checks[k]).join(', '));
    }
   }
  }
 }finally{await context.unroute('**/*',blockWrites)}
}
try{
 browser=await chromium.launch({headless:false});
 context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:false,serviceWorkers:'block'});
 page=await context.newPage();
 await page.goto(origin+'/login');
 await pause('An eligible authorized test-account operator must sign in manually using a synthetic-data-only account and open Personal Finance Overview. Never enter credentials in the terminal.');
 if(new URL(page.url()).origin!==origin||new URL(page.url()).pathname!=='/dashboard')throw Error('Personal overview not selected');
 await inspect(personal);
 await page.setViewportSize({width:1440,height:900});
 await page.goto(origin+'/workspaces');
 await pause('Select the existing authorized synthetic CA practice and open Practice overview. Do not use a customer workspace.');
 const selected=new URL(page.url());
 if(selected.origin!==origin||selected.pathname!=='/ca')throw Error('CA practice overview not selected');
 const scope=await page.evaluate(async chosen=>{
  const r=await fetch('/api/ca/workspaces',{cache:'no-store'});
  if(!r.ok)return null;
  const data=await r.json();
  if(!Array.isArray(data.workspaces))return null;
  const managed=data.workspaces.filter(w=>['owner','admin'].includes(w.role)&&typeof w.workspace_id==='string');
  return chosen?managed.find(w=>w.workspace_id===chosen)?.workspace_id||null:managed.length===1?managed[0].workspace_id:null;
 },selected.searchParams.get('workspaceId'));
 if(!scope)throw Error('Select an explicit authorized synthetic practice before CA checks.');
 await inspect(practice,scope);
}finally{
 try{writeFileSync(report,JSON.stringify({expected,attempted:results.length,passed:results.filter(r=>r.passed).length,results},null,2),{flag:'wx'})}
 finally{try{await context?.close()}finally{try{await browser?.close()}finally{io.close()}}}
}
if(results.length!==expected||results.some(r=>!r.passed))process.exitCode=1;
