// Build-only UI fixtures: actual client components, fake HTTP responses, no auth substitution in deployed code.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,existsSync,readdirSync,cpSync,symlinkSync} from 'node:fs';
import {brotliDecompressSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='qa/workspace-fixture-verification-2026-11-24')throw Error('Fixture runner is preview branch only');
const root=process.cwd(),temp=mkdtempSync(join(tmpdir(),'bankverto-workspace-fixture-'));
const cleanEnv={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:temp,LANG:'C.UTF-8',NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',CI:'1',VERCEL_ENV:'preview',BANKVERTO_DESIGN_PREVIEW:'1',PLAYWRIGHT_BROWSERS_PATH:join(temp,'browsers')};
let browser,launchBrowser;
const servers=[];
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

const W1='11111111-1111-4111-8111-111111111111',W2='22222222-2222-4222-8222-222222222222';
const accounts=[{id:'fixture-a',name:'Synthetic salary',institution:'Sample bank',account_type:'bank',currency:'INR',last4:null,active:true,statementCount:2},{id:'fixture-b',name:'Synthetic archived',institution:null,account_type:'cash',currency:'INR',last4:null,active:false,statementCount:0}];
const clients=[{id:'fixture-client-a',name:'Synthetic practice A client',email:null,status:'active',created_at:'2026-11-01'},{id:'fixture-client-b',name:'Synthetic practice B client',email:null,status:'active',created_at:'2026-11-02'}];
const fixtureBanner='Synthetic workspace UI fixture — no authenticated session or database';
const results=[];
async function workspaceQA(expect){
 const dir=join(temp,'workspace');mkdirSync(dir,{recursive:true});symlinkSync(join(root,'node_modules'),join(dir,'node_modules'),'dir');
 const files=['app/accounts/page.tsx','app/ca/clients/page.tsx','app/ca/CAWorkspaceLink.tsx','app/ca/CAWorkspaceSwitcher.tsx','app/components/ActionIcon.tsx','app/components/PageHeader.tsx','app/components/TableFrame.tsx','app/components/RowActions.tsx','app/components/ConfirmAction.tsx','app/components/icons/iconRegistry.ts','lib/ca-workspace-request.ts','lib/ca-navigation.ts','lib/display-date.ts','lib/workspace-directory-contract.ts','app/globals.css','app/styles','app/fonts','tsconfig.json'];
 for(const path of files){const dest=join(dir,path);mkdirSync(dirname(dest),{recursive:true});cpSync(join(root,path),dest,{recursive:true})}
 writeFileSync(join(dir,'package.json'),JSON.stringify({name:'bankverto-synthetic-workspace',private:true,dependencies:{next:'16.4.6',react:'19.2.0','react-dom':'19.2.0','lucide-react':'^0.468.0'}}));
 const original=readFileSync(join(root,'app/layout.tsx'),'utf8');
 const imports=original.split('\n').filter(line=>/^import .*\.css["'];$/.test(line)).join('\n');
 const font=original.slice(original.indexOf('const neueCorp=localFont('),original.indexOf('export const metadata'));
 assert(imports.includes('system/workflows.css')&&font.includes('font-neue-corp'));
 writeFileSync(join(dir,'app/layout.tsx'),"import localFont from 'next/font/local';\n"+imports+'\n'+font+'\nexport const dynamic="force-dynamic";\nexport const metadata={robots:{index:false,follow:false}};\nexport default function Layout({children}:{children:React.ReactNode}){return <html lang="en-IN" className={neueCorp.variable}><body><aside role="note">'+fixtureBanner+'</aside><div className="app-root has-persistent-nav"><div className="persistent-nav" aria-hidden="true">Synthetic navigation</div><div className="root-content" id="main-content">{children}</div></div></body></html>}');
 writeFileSync(join(dir,'app/page.tsx'),'export default function Home(){return <main><h1>Local workspace fixture</h1></main>}');
 // No proxy, auth handlers, server API routes or database adapter exist in this temporary app.
 // Only the actual client components and shared CSS are compiled. Browser requests are intercepted.
 run(process.execPath,[join(dir,'node_modules/next/dist/bin/next'),'build','--webpack'],dir);await start(dir,3212);
 for(const width of [320,768,1440]){
  const {context,page,origin}=await isolatedContext(3212,width);
  let accountMode='valid',clientMode='valid',writes=0;
  const reply=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  await page.route('**/api/accounts',route=>{if(route.request().method()!=='GET'){writes++;return reply(route,{error:'Fixture writes are forbidden'},403)}return accountMode==='bad'?reply(route,{accounts:[null]}):accountMode==='error'?reply(route,{error:'Fixture account outage'},503):reply(route,{accounts,capacity:{known:true,limit:1,planCode:'personal_free'}})});
  await page.route('**/api/ca/workspaces',route=>reply(route,{workspaces:[{workspace_id:W1,workspace_name:'Practice A',role:'owner'},{workspace_id:W2,workspace_name:'Practice B',role:'client'}]}));
  await page.route('**/api/ca/clients*',route=>{if(route.request().method()!=='GET'){writes++;return reply(route,{error:'Fixture writes are forbidden'},403)}const selected=new URL(route.request().url()).searchParams.get('workspaceId');return clientMode==='wrong'?reply(route,{workspaceId:W2,canManageClients:true,clients:[clients[1]]}):clientMode==='error'?reply(route,{error:'Fixture practice outage'},503):reply(route,{workspaceId:selected,canManageClients:selected===W1,clients:[selected===W1?clients[0]:clients[1]]})});
  async function check(name,fn){try{await fn();results.push({width,name,passed:true})}catch(e){results.push({width,name,passed:false,detail:String(e.message).split('\n')[0].slice(0,240)})}}
  async function open(path){const response=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);await expect(page.getByText(fixtureBanner,{exact:true})).toBeVisible()}
  async function layout(){await page.evaluate(()=>document.fonts.ready);const dims=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));assert(dims.scroll<=dims.viewport+2,'page overflow '+JSON.stringify(dims))}
  try{
   await check('personal-account-filters-capacity',async()=>{accountMode='valid';await open('/accounts');await expect(page.getByRole('link',{name:'Synthetic salary',exact:true})).toBeVisible();await page.getByRole('button',{name:'Archived',exact:true}).click();await expect(page.getByRole('link',{name:'Synthetic archived',exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Synthetic salary',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'All accounts',exact:true}).click();await page.getByRole('searchbox',{name:'Find an account'}).fill('no match');await expect(page.getByText('No accounts match these filters')).toBeVisible();await page.getByRole('button',{name:'Clear filters'}).click();await page.locator('details.account-create > summary').click();await expect(page.getByRole('button',{name:'Create account',exact:true})).toBeDisabled();await layout()});
   await check('personal-malformed-and-recovery',async()=>{accountMode='bad';await open('/accounts');await expect(page.getByText('Account list unavailable')).toBeVisible();await expect(page.getByText('No accounts yet')).toHaveCount(0);accountMode='valid';await page.getByRole('button',{name:'Retry',exact:true}).click();await expect(page.getByRole('link',{name:'Synthetic salary',exact:true})).toBeVisible()});
   await check('ca-manager-and-scoped-links',async()=>{clientMode='valid';await open('/ca/clients?workspaceId='+W1);const link=page.getByRole('link',{name:clients[0].name,exact:true});await expect(link).toBeVisible();await expect(link).toHaveAttribute('href','/ca/documents?clientId=fixture-client-a&workspaceId='+W1);await expect(page.getByText('Add client',{exact:true})).toBeVisible();await page.getByRole('searchbox',{name:'Find a client'}).fill('no match');await expect(page.getByRole('button',{name:'Clear search'})).toBeVisible();await page.getByRole('button',{name:'Clear search'}).click();await expect(link).toBeVisible();await layout()});
   await check('ca-switch-read-only',async()=>{clientMode='valid';await open('/ca/clients?workspaceId='+W1);await expect(page.getByRole('link',{name:clients[0].name,exact:true})).toBeVisible();await page.getByRole('combobox',{name:'Practice'}).selectOption(W2);await expect(page.getByRole('link',{name:clients[1].name,exact:true})).toBeVisible();await expect(page.getByRole('link',{name:clients[0].name,exact:true})).toHaveCount(0);await expect(page.getByText('Add client',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Delete '+clients[1].name})).toHaveCount(0);await layout()});
   await check('ca-mismatched-scope-fail-closed',async()=>{clientMode='wrong';await open('/ca/clients?workspaceId='+W1);await expect(page.getByText('Client directory unavailable')).toBeVisible();await expect(page.getByRole('link',{name:clients[1].name,exact:true})).toHaveCount(0);await expect(page.getByText('Add client',{exact:true})).toHaveCount(0);clientMode='valid';await page.getByRole('button',{name:'Retry',exact:true}).click();await expect(page.getByRole('link',{name:clients[0].name,exact:true})).toBeVisible()});
   assert.equal(writes,0,'Fixture must not submit mutations');
  }finally{await context.close().catch(()=>{});await browser.close().catch(()=>{});browser=undefined}
 }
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

 await workspaceQA(expect);
}finally{
 if(browser)await browser.close().catch(()=>{});for(const child of servers)child.kill('SIGTERM');rmSync(temp,{recursive:true,force:true});
 console.log('WORKSPACE FIXTURE SUMMARY '+JSON.stringify({passed:results.filter(r=>r.passed).length,attempted:results.length,total:15,failures:results.filter(r=>!r.passed)}));
}
assert.equal(results.filter(r=>r.passed).length,15,'Workspace fixture checks incomplete');
console.log('ALL SYNTHETIC WORKSPACE UI CHECKS PASSED');
