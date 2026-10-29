const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const harness=require('./mobile-ledger-harness.cjs');
(async()=>{
 const phase=process.argv[2]||'after',output=path.resolve('docs/mobile-ledger-2026-10-29');
 const executable=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||chromium.executablePath();
 assert(fs.existsSync(executable),'No existing Chromium executable: set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH; this script never installs browsers.');
 const baseline=phase==='before'?process.env.MOBILE_LEDGER_BASE:undefined;
 if(phase==='before')assert(baseline,'Set MOBILE_LEDGER_BASE to the baseline commit for before screenshots.');
 const h=await harness(path.resolve('/tmp/bankverto-mobile-ledger-'+phase),{baseline});
 let browser;try{browser=await chromium.launch({headless:true,executablePath:executable})}catch(error){await h.close();throw error}let results=[];
 try{for(const width of [320,360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
  await page.goto(h.url);await page.locator('.transaction-ledger tbody tr').first().waitFor();await page.evaluate(()=>document.fonts.ready);await page.locator('select[aria-label="Transaction category"]').first().waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('select[aria-label="Transaction category"]').disabled);
  const measure=()=>page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,rows:[...document.querySelectorAll('.transaction-ledger tbody tr')].map(row=>({height:row.getBoundingClientRect().height,cells:[...row.children].map(cell=>({label:cell.dataset.label,x:cell.getBoundingClientRect().x,y:cell.getBoundingClientRect().y,width:cell.getBoundingClientRect().width,height:cell.getBoundingClientRect().height}))}))}));
  const m=await measure();
  if(phase==='after')assert(m.scrollWidth<=width,`ledger overflow at ${width}`);
  results.push({mode:'ledger',...m});
  if(width<=768)await page.screenshot({path:path.join(output,`${phase}-${width}.png`),fullPage:true});
  if(width===390){await page.locator('.record-selection input').first().check();await page.screenshot({path:path.join(output,`${phase}-selected-390.png`),fullPage:true});}
  for(const mode of ['readonly','ca','empty','shared']){
   await page.goto(h.url+'/?mode='+mode);await page.locator('h1').waitFor();await page.evaluate(()=>document.fonts.ready);
   if(mode!=='empty'&&mode!=='shared')await page.waitForFunction(()=>!!document.querySelector('.transaction-accounting')||document.body.innerText.includes('View only'));
   const state=await measure();
   if(phase==='after')assert(state.scrollWidth<=width,`${mode} overflow at ${width}`);
   results.push({mode,...state});
   if(width===390||width===768)await page.screenshot({path:path.join(output,`${phase}-${mode}-${width}.png`),fullPage:true});
  }
  if(phase==='after'&&width<=660){
   await page.goto(h.url);await page.waitForFunction(()=>!!document.querySelector('.record-selection'));
   const geometry=await page.evaluate(()=>{
    const rows=[...document.querySelectorAll('.transaction-ledger tbody tr')];let overlaps=[];
    for(const [i,row] of rows.entries()){
     const cells=[...row.querySelectorAll(':scope>td:not([data-label="Amount"]),.ledger-amount-values,.transaction-accounting')].map(el=>({label:el.dataset.label,rect:el.getBoundingClientRect()}));
     for(let a=0;a<cells.length;a++)for(let b=a+1;b<cells.length;b++){
      const x=cells[a].rect,y=cells[b].rect;
      if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)overlaps.push([i,cells[a].label,cells[b].label]);
     }
    }
    return {overlaps,targets:[...document.querySelectorAll('.record-selection,.transaction-review-details>summary,.transaction-accounting>summary,.review-action .btn,.category-cell select,.ledger-narration-disclosure>summary')].map(el=>({label:el.getAttribute('aria-label')||el.textContent.slice(0,30),height:el.getBoundingClientRect().height})),captions:[...document.querySelectorAll('.transaction-ledger td')].every(el=>getComputedStyle(el,'::before').display==='none')};
   });
   assert.deepEqual(geometry.overlaps,[]);assert(geometry.captions);assert(geometry.targets.every(x=>x.height>=44),JSON.stringify(geometry.targets));
   const narration=page.locator('.ledger-narration-disclosure>summary').nth(1);await narration.click();assert.equal(await narration.evaluate(el=>getComputedStyle(el.querySelector('.original-bank-narration')).webkitLineClamp),'none');
   await page.locator('.record-selection input').first().focus();await page.keyboard.press('Tab');assert.match(await page.evaluate(()=>document.activeElement.textContent),/Payee and review details/);
   await page.goto(h.url+'/?mode=ca');await page.locator('.transaction-accounting>summary').first().click();await page.getByRole('button',{name:'Add allocation',exact:true}).first().click();assert(await page.getByText('Ledger account',{exact:true}).first().isVisible());assert((await measure()).scrollWidth<=width);
  }
  await page.close();
 }
 fs.writeFileSync(path.join(output,phase+'-measurements.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(x=>({width:x.width,mode:x.mode,scroll:x.scrollWidth,heights:x.rows.map(r=>Math.round(r.height))}))));
 }finally{await browser.close();await h.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
