// Local operator-only acceptance checks. Never run in CI or a deployment.
import {chromium} from 'playwright';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {writeFileSync} from 'node:fs';
if(process.env.CI||process.env.VERCEL||!stdin.isTTY)throw Error('Interactive local operator only');
const origin='https://bankverto.com';
const personal=[['/dashboard','Overview'],['/accounts','Financial accounts'],['/transactions','Transactions'],['/statements','Statements'],['/analytics','Analytics'],['/settings','Personal settings'],['/billing','Billing & usage']];
const practice=[['/ca','Practice overview'],['/ca/clients','Clients'],['/ca/review','Transactions to review'],['/ca/reconciliation','Statement checks'],['/ca/invoices','Invoice matching'],['/ca/settings','CA workspace settings'],['/ca/billing','Billing and usage']];
const widths=[390,768,1440], results=[];
const io=createInterface({input:stdin,output:stdout});
const browser=await chromium.launch({headless:false});
const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:false});
const page=await context.newPage();
const pause=async message=>{if((await io.question(message+' Type READY to continue, or anything else to stop: ')).trim()!=='READY')throw Error('Operator stopped')};
const blockWrites=async route=>{const req=route.request();if(new URL(req.url()).origin===origin&&!['GET','HEAD','OPTIONS'].includes(req.method()))return route.abort();return route.continue()};
async function inspect(routes,scope=''){
 await context.route('**/*',blockWrites);
 try{for(const width of widths){
  await page.setViewportSize({width,height:900});
  for(const [path,heading] of routes){
   const checks={navigation:false,heading:false,noOverflow:false,keyboard:false,noPageError:false,noServerError:false};let exceptions=0,serverErrors=0;
   const onError=()=>exceptions++;
   const onResponse=r=>{if(new URL(r.url()).origin===origin&&r.status()>=500)serverErrors++};
   page.on('pageerror',onError);page.on('response',onResponse);
   try{
    const url=new URL(path,origin);
    if(scope)url.searchParams.set('workspaceId',scope);
    const res=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
    checks.navigation=Boolean(res?.ok()&&new URL(page.url()).origin===origin&&new URL(page.url()).pathname===path);
    const title=page.getByRole('heading',{level:1,name:heading,exact:true});
    await title.waitFor({state:'visible',timeout:10000});
    checks.heading=true;
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    checks.noOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2);
    await page.keyboard.press('Tab');
    checks.keyboard=await page.evaluate(()=>Boolean(document.activeElement&&document.activeElement!==document.body&&document.activeElement!==document.documentElement));
   }catch{/* Do not store raw errors, URLs, financial data or identifiers. */}
   finally{
    checks.noPageError=exceptions===0;checks.noServerError=serverErrors===0;
    page.off('pageerror',onError);page.off('response',onResponse);
    const passed=Object.values(checks).every(Boolean);
    results.push({path,width,passed,checks});
    console.log(passed?'PASS':'FAIL',path,width,Object.keys(checks).filter(k=>!checks[k]).join(', '));
   }
  }
 }}finally{await context.unroute('**/*',blockWrites)}
}
try{
 await page.goto(origin+'/login');
 await pause('An eligible authorized test-account operator must sign in manually, using a synthetic-data-only account, select Personal Finance and open Overview. Never enter credentials in this terminal.');
 if(new URL(page.url()).origin!==origin||new URL(page.url()).pathname!=='/dashboard')throw Error('Personal overview not selected');
 await inspect(personal);
 await page.setViewportSize({width:1440,height:900});
 await page.goto(origin+'/workspaces');
 await pause('Select the authorized synthetic CA practice and open Practice overview. Do not use a customer workspace.');
 const selected=new URL(page.url());
 if(selected.origin!==origin||selected.pathname!=='/ca')throw Error('CA practice overview not selected');
 const scope=selected.searchParams.get('workspaceId')||'';
 await inspect(practice,scope);
}finally{
 writeFileSync('bankverto-live-readonly-qa.json',JSON.stringify({expected:42,attempted:results.length,passed:results.filter(r=>r.passed).length,results},null,2),{flag:'wx'});
 await context.close();await browser.close();io.close();
}
if(results.length!==42||results.some(r=>!r.passed))process.exitCode=1;
