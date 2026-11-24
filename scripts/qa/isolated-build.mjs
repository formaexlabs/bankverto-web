// Verification-only Vercel build runner. Never merge this branch.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,existsSync,readdirSync} from 'node:fs';
import {brotliDecompressSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';

if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='qa/redesign-local-browser-2026-11-24')throw Error('Verification runner must run only in the dedicated Preview branch');
const root=process.cwd(),temp=mkdtempSync(join(tmpdir(),'bankverto-browser-qa-'));
const cleanEnv={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:temp,LANG:'C.UTF-8',NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',CI:'1',VERCEL_ENV:'preview',BANKVERTO_DESIGN_PREVIEW:'1',PLAYWRIGHT_BROWSERS_PATH:join(temp,'browsers')};
const widths=[320,375,390,660,768,1024,1440,1920];
const routes=['/','/features','/personal-finance','/accountant-workspace','/pricing','/bank-statement-converter','/features/pdf-bank-statement-converter','/features/image-bank-statement-converter','/features/bank-export-converter','/features/bank-statement-to-tally-xml','/personal-finance/subscription-tracker','/personal-finance/ai-money-assistant','/privacy','/terms','/refunds','/cookies','/contact','/subprocessors'];
const fixture={"package.json":"{\n  \"name\": \"bankverto-astryx-pilot\",\n  \"version\": \"0.0.1\",\n  \"private\": true,\n  \"scripts\": {\n    \"dev\": \"next dev --hostname 127.0.0.1\",\n    \"build\": \"next build\",\n    \"start\": \"next start --hostname 127.0.0.1\"\n  },\n  \"dependencies\": {\n    \"@astryxdesign/core\": \"0.7.16\",\n    \"@astryxdesign/theme-neutral\": \"0.7.16\",\n    \"@stylexjs/stylex\": \"0.19.1\",\n    \"next\": \"16.4.6\",\n    \"react\": \"19.2.0\",\n    \"react-dom\": \"19.2.0\"\n  }\n}\n","app/layout.jsx":"import '@astryxdesign/core/astryx.css';\nimport '@astryxdesign/theme-neutral/theme.css';\nimport './pilot.css';\nexport const metadata={title:'Bankverto | isolated Astryx pilot',robots:{index:false,follow:false}};\nexport default function Layout({children}){return <html lang=\"en\"><body>{children}</body></html>;}\n","app/page.jsx":"'use client';\nimport {useState} from 'react';\nimport {Theme} from '@astryxdesign/core/theme';\nimport {neutralTheme} from '@astryxdesign/theme-neutral/built';\nimport {Button} from '@astryxdesign/core/Button';\n\nconst entries=[{name:'Office supplies',direction:'Debit',amount:'₹1,250.00'},{name:'Client payment',direction:'Credit',amount:'₹8,000.00'}];\n\nexport default function Pilot(){\n const [selected,setSelected]=useState(0);\n const [reviewed,setReviewed]=useState([]);\n const entry=entries[selected];\n return <main className=\"pilot\">\n  <p className=\"kicker\">BANKVERTO / COMPONENT LAB</p>\n  <h1>Review a financial record.</h1>\n  <p>Local synthetic fixture. No customer information, network requests or persisted changes.</p>\n  <Theme theme={neutralTheme}>\n   <section className=\"panel\" aria-labelledby=\"record-heading\">\n    <h2 id=\"record-heading\">Statement review</h2>\n    <div role=\"group\" aria-label=\"Sample records\" className=\"records\">{entries.map((item,i)=><Button key={item.name} label={item.name} variant={i===selected?'secondary':'ghost'} onClick={()=>setSelected(i)} aria-pressed={i===selected}/>)}</div>\n    <dl><div><dt>Description</dt><dd>{entry.name}</dd></div><div><dt>Direction</dt><dd>{entry.direction}</dd></div><div><dt>Amount</dt><dd className=\"money\">{entry.amount}</dd></div></dl>\n    <div className=\"actions\"><Button label=\"Mark sample reviewed\" variant=\"primary\" isDisabled={reviewed.includes(selected)} onClick={()=>setReviewed(prev=>prev.includes(selected)?prev:[...prev,selected])}/><Button label=\"Reset sample\" variant=\"secondary\" onClick={()=>{setReviewed([]);setSelected(0);}}/></div>\n    <p role=\"status\" aria-live=\"polite\">{reviewed.length} of {entries.length} sample records reviewed.</p>\n   </section>\n  </Theme>\n </main>;\n}\n","app/pilot.css":":root{font-family:system-ui,sans-serif;color:#191b1a;background:#f7f6f2;--ink:#191b1a;--paper:#fff;--line:#d9ddd6;--accent:#a73500;--feedback:140ms}\n*{box-sizing:border-box}body{margin:0}.pilot{width:min(100% - 32px,760px);margin:48px auto;min-width:0}.pilot h1{font-size:clamp(30px,5vw,52px);letter-spacing:-.035em;line-height:1.1;margin:12px 0}.kicker{font-size:12px;letter-spacing:.08em;color:var(--accent);font-weight:700}.panel{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:24px;margin:24px 0;min-width:0}.panel h2{font-size:20px;margin:0 0 18px}.records,.actions{display:flex;flex-wrap:wrap;gap:8px}.panel button{min-height:44px;max-width:100%;font:inherit;transition:background-color var(--feedback) ease-out,transform var(--feedback) ease-out}.panel button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}.panel button[aria-pressed=\"true\"]{outline:1px solid var(--accent);outline-offset:-1px}.panel button:active:not(:disabled):not([aria-disabled=\"true\"]){transform:scale(.97)}.panel dl{margin:24px 0}.panel dl>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;border-bottom:1px solid var(--line);padding:12px 0}.panel dd{margin:0;text-align:right;overflow-wrap:anywhere}.money{font-variant-numeric:tabular-nums;font-weight:700}.panel [role=status]{font-size:14px;color:#514b45;margin:16px 0 0}@media(max-width:480px){.pilot{margin:24px auto}.panel{padding:16px}.records,.actions{flex-direction:column}.panel button{width:100%}}@media(prefers-reduced-motion:reduce){.panel button{transition:none!important;animation:none!important;transform:none!important}}\n"};
let browser,launchBrowser;
const servers=[];
let failed=0;
const results={public:{passed:0,attempted:0,total:widths.length*routes.length,failures:[]},astryx:{passed:0,attempted:0,total:5,failures:[]}};
const run=(cmd,args,cwd)=>execFileSync(cmd,args,{cwd,env:cleanEnv,stdio:'inherit',timeout:240000});
async function start(cwd,port){
 const child=spawn(process.execPath,[join(cwd,'node_modules/next/dist/bin/next'),'start','--hostname','127.0.0.1','--port',String(port)],{cwd,env:cleanEnv,stdio:['ignore','inherit','inherit']});
 servers.push(child);
 for(let i=0;i<80;i++){
  if(child.exitCode!==null)throw Error('Local Next process exited');
  try{const r=await fetch('http://127.0.0.1:'+port+'/');if(r.ok)return;}catch{}
  await delay(500);
 }
 throw Error('Local Next startup did not return HTTP 200');
}
async function isolatedContext(port,width){
 // Each viewport owns an independent browser process.
 if(browser)await browser.close().catch(()=>{});
 browser=await launchBrowser();
 if(!browser.isConnected())throw Error('Chromium disconnected before context creation');
 browser.on('disconnected',()=>console.log('CHROMIUM DISCONNECTED '+port+' '+width));
 const context=await browser.newContext({viewport:{width,height:width<=768?844:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const origin='http://127.0.0.1:'+port;
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const page=await context.newPage();
 await page.addInitScript(()=>{window.__qaCsp=[];document.addEventListener('securitypolicyviolation',e=>window.__qaCsp.push(e.violatedDirective))});
 return {context,page,origin};
}
async function checkSample(page,expect){
 const group=page.getByRole('group',{name:'Choose synthetic sample output format'});
 for(const name of ['TABLE','CSV','XLSX','JSON']){
  const b=group.getByRole('button',{name,exact:true});await expect(b).toBeVisible();
  const rect=await b.boundingBox();assert(rect&&Math.min(rect.width,rect.height)>=43,'format target too small '+name);
  await b.click();await expect(b).toHaveAttribute('aria-pressed','true');
 }
 const code=page.locator('#bv-sample-output pre');await expect(code).toContainText('"runningBalance": "112000.00"');await code.focus();await expect(code).toBeFocused();
 const previous=page.getByRole('button',{name:'Previous source row'}),next=page.getByRole('button',{name:'Next source row'});
 await expect(previous).toBeDisabled();await next.click();await expect(page.getByText('₹1,03,580.00',{exact:true})).toBeVisible();
 await next.click();await expect(next).toBeDisabled();await previous.click();await previous.click();await expect(previous).toBeDisabled();
 await group.getByRole('button',{name:'TABLE',exact:true}).click();
 assert.equal(await page.locator('#bv-hero-heading').evaluate(el=>getComputedStyle(el).animationName),'none');
}
async function publicQA(expect){
 await start(root,3210);
 let passed=0;
 for(const width of widths){
  let session;
  try{session=await isolatedContext(3210,width)}catch(e){failed+=routes.length;results.public.failures.push({width,stage:'browser-startup'});console.log('PUBLIC CHROMIUM STARTUP FAIL '+width+': '+String(e.message).slice(0,600));continue}
  const {context,page,origin}=session;
  for(const path of routes){
   results.public.attempted++;
   try{
    const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:15000});assert.equal(response.status(),200);
    await expect(page.getByText('Design-only preview · No customer data, account access or payments.',{exact:true})).toBeVisible({timeout:5000});
    assert(response.headers()['x-robots-tag']?.includes('noindex'));
    const heading=page.getByRole('heading',{level:1});await expect(heading).toHaveCount(1);await expect(heading).toBeVisible();
    await page.evaluate(()=>document.fonts.ready);
    const size=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    assert(size.scroll<=size.viewport+2,'horizontal document overflow '+JSON.stringify(size));
    if(width<=390){const rect=await heading.boundingBox();assert(rect&&rect.x>=-2&&rect.x+rect.width<=width+2,'heading outside viewport')}
    if(path==='/')await checkSample(page,expect);
    assert.deepEqual(await page.evaluate(()=>window.__qaCsp),[],'unexpected CSP violation');
    passed++;results.public.passed++;
   }catch(e){failed++;const detail=String(e.message).split('\n')[0].slice(0,180);results.public.failures.push({width,path,detail});console.log('QA FAIL '+width+' '+path+': '+detail)}
  }
  await context.close().catch(()=>{});await browser.close().catch(()=>{});browser=undefined;
 }
 for(const child of servers.splice(0))child.kill('SIGTERM');
 console.log('PUBLIC BROWSER MATRIX '+passed+'/'+(widths.length*routes.length));
}
async function astryxQA(expect){
 const dir=join(temp,'pilot');
 for(const [name,body] of Object.entries(fixture)){const dest=join(dir,name);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,name==='app/layout.jsx'?body.replace('export const metadata=', 'export const dynamic="force-dynamic";\nexport const metadata='):body)}
 // Reproduce the stricter, data-free preview nonce policy. No provider connections.
 writeFileSync(join(dir,'proxy.js'),`import {NextResponse} from 'next/server';
 export function proxy(request){const nonce=Buffer.from(crypto.randomUUID()).toString('base64');
 const policy="default-src 'self'; script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; frame-src 'none'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";
 const headers=new Headers(request.headers);headers.set('x-nonce',nonce);headers.set('Content-Security-Policy',policy);const res=NextResponse.next({request:{headers}});res.headers.set('Content-Security-Policy',policy);return res}
 export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)']};
 `);
 run('npm',['install','--no-audit','--no-fund','--package-lock-only'],dir);
 run('npm',['ci','--no-audit','--no-fund'],dir);
 console.log('ASTRYX INSTALL PASS');
 run('npm',['run','build'],dir);console.log('ASTRYX BUILD PASS');
 await start(dir,3211);
 let passed=0;
 for(const width of [320,375,768,1024,1440]){
  let session;
  try{session=await isolatedContext(3211,width)}catch(e){failed++;results.astryx.failures.push({width,stage:'browser-startup'});console.log('ASTRYX CHROMIUM STARTUP FAIL '+width+': '+String(e.message).slice(0,600));continue}
  const {context,page,origin}=session;
  results.astryx.attempted++;
  try{
   const res=await page.goto(origin,{waitUntil:'domcontentloaded'});assert.equal(res.status(),200);
   const select=page.getByRole('button',{name:'Client payment'}),mark=page.getByRole('button',{name:'Mark sample reviewed'}),reset=page.getByRole('button',{name:'Reset sample'});
   await select.focus();await page.keyboard.press('Enter');await expect(select).toHaveAttribute('aria-pressed','true');
   await expect(page.getByText('₹8,000.00',{exact:true})).toBeVisible();
   const counter=page.locator('section.panel > p[role="status"]');await expect(counter).toHaveCount(1);await expect(counter).toHaveText('0 of 2 sample records reviewed.');
   await mark.click();await expect(mark).toHaveAttribute('aria-disabled','true');await expect(counter).toHaveText('1 of 2 sample records reviewed.');
   await reset.click();await expect(counter).toHaveText('0 of 2 sample records reviewed.');await expect(mark).not.toHaveAttribute('aria-disabled','true');
   const dims=await mark.boundingBox();assert(dims&&dims.height>=43,'touch target');
   const size=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert(size.scroll<=size.viewport+2,'overflow');
   assert.deepEqual(await page.evaluate(()=>window.__qaCsp),[],'CSP violation');
   passed++;results.astryx.passed++;console.log('ASTRYX QA PASS '+width);
  }catch(e){failed++;results.astryx.failures.push({width,detail:String(e.message).split('\n')[0].slice(0,180)});console.log('ASTRYX QA FAIL '+width+': '+String(e.message).slice(0,280))}
  finally{await context.close().catch(()=>{});await browser.close().catch(()=>{});browser=undefined}
 }
 console.log('ASTRYX BROWSER MATRIX '+passed+'/5');
}
try{
 const deps=join(temp,'browser');mkdirSync(deps,{recursive:true});writeFileSync(join(deps,'package.json'),JSON.stringify({private:true,dependencies:{'@playwright/test':'1.56.1','@sparticuz/chromium':'141.0.0'}}));
 run('npm',['install','--ignore-scripts','--no-audit','--no-fund'],deps);
 // Use the browser release supported by the pinned Playwright version.
 run(process.execPath,[join(deps,'node_modules/playwright/cli.js'),'install','--only-shell','chromium'],deps);
 const require=createRequire(join(deps,'package.json'));
 process.env.PLAYWRIGHT_BROWSERS_PATH=cleanEnv.PLAYWRIGHT_BROWSERS_PATH;
 const {chromium,expect}=require('@playwright/test');
 // Vercel's AL2023 build image lacks NSS and NSPR. Extract the AL2023
 // compatibility libraries from the pinned npm archive into temporary storage.
 // Do not replace the Playwright-managed executable or change system packages.
 const archive=join(deps,'node_modules/@sparticuz/chromium/bin/al2023.tar.br');
 assert(existsSync(archive),'Pinned AL2023 library archive missing');
 const libRoot=join(temp,'al2023-deps');mkdirSync(libRoot,{recursive:true});
 const tar=join(temp,'al2023.tar');writeFileSync(tar,brotliDecompressSync(readFileSync(archive)));
 run('tar',['-xf',tar,'-C',libRoot],deps);
 const candidates=[libRoot,join(libRoot,'lib'),join(libRoot,'al2023','lib'),join(libRoot,'lib64')];
 const libDir=candidates.find(dir=>existsSync(join(dir,'libnss3.so'))&&existsSync(join(dir,'libnspr4.so')));
 assert(libDir,'AL2023 NSS/NSPR libraries not found after extraction: '+readdirSync(libRoot).join(','));
 cleanEnv.LD_LIBRARY_PATH=[libDir,process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
 process.env.LD_LIBRARY_PATH=cleanEnv.LD_LIBRARY_PATH;
 console.log('AL2023 NSS AND NSPR LIBRARIES AVAILABLE');
 launchBrowser=async()=>chromium.launch({headless:true,env:cleanEnv,timeout:30000});
 // Fail once at preflight instead of reporting 149 unexecuted checks as failures.
 browser=await launchBrowser();
 const preflight=await browser.newPage();await preflight.setContent('<h1>Browser ready</h1>');await expect(preflight.getByRole('heading',{name:'Browser ready'})).toBeVisible();
 await browser.close();browser=undefined;console.log('PLAYWRIGHT CHROMIUM PREFLIGHT PASS');
 try{await publicQA(expect)}catch(e){failed++;console.log('PUBLIC QA BLOCKER '+String(e.message).slice(0,400))}
 try{await astryxQA(expect)}catch(e){failed++;console.log('ASTRYX QA BLOCKER '+String(e.message).slice(0,400))}
}finally{
 if(browser)await browser.close().catch(()=>{});for(const child of servers)child.kill('SIGTERM');rmSync(temp,{recursive:true,force:true});
}
console.log('FINAL QA SUMMARY '+JSON.stringify(results));
assert.equal(results.public.passed,results.public.total,'Public matrix incomplete');assert.equal(results.astryx.passed,results.astryx.total,'Astryx matrix incomplete');
if(failed)throw Error('Verification failed: '+failed+' checks');console.log('ALL ISOLATED QA CHECKS PASSED');
