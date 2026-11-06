/* Browser-level visual smoke tests for the BankVerto V2 revamp.
   The app runs with synthetic placeholder configuration. No customer data is used. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.BV_TEST_BASE_URL||'http://127.0.0.1:3100';
const routes=['/','/features','/bank-statement-converter','/personal-finance','/accountant-workspace','/pricing','/login','/signup','/privacy','/terms','/policies'];
async function check(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 let failures=[];
 try{
  for(const width of [375,390,1440]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
   try{
    for(const route of routes){
     const response=await page.goto(url+route,{waitUntil:'domcontentloaded',timeout:45000}).catch(e=>{throw Error('Navigation '+route+': '+e.message)});
     await page.waitForTimeout(400);
     if(!response||response.status()>=500)throw Error(route+' returned '+(response?.status()??'no response'));
     const geometry=await page.evaluate(()=>({viewport:window.innerWidth,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth}));
     if(geometry.scrollWidth>geometry.viewport+1)failures.push(width+'px '+route+' horizontal overflow '+JSON.stringify(geometry));
     const main=await page.locator('main').count();
     if(!main)failures.push(width+'px '+route+' has no main element');
     console.log('BROWSER',width,route,'HTTP',response.status(),'SCROLL',geometry.scrollWidth);
    }
    await page.goto(url+'/',{waitUntil:'domcontentloaded',timeout:45000});
    const hero=page.locator('[data-revamp-hero]');
    await hero.waitFor({state:'visible',timeout:30000});
    if(!(await hero.getByText('SYNTHETIC SAMPLE').isVisible()))failures.push(width+'px synthetic label missing');
    const sampleLink=hero.getByRole('link',{name:'Explore a sample'});
    const sampleHref=await sampleLink.getAttribute('href');
    await sampleLink.click();
    await page.waitForTimeout(350);
    const sampleElement=page.locator('#conversion-preview');
    const targetCount=await sampleElement.count();
    const samplePosition=targetCount===1?await sampleElement.evaluate(el=>{const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,scrollY:window.scrollY,height:innerHeight,visible:r.top<innerHeight&&r.bottom>0}}):null;
    console.log('SAMPLE-ANCHOR',width,JSON.stringify({href:sampleHref,hash:new URL(page.url()).hash,targetCount,position:samplePosition}));
    if(sampleHref!=='#conversion-preview'||targetCount!==1||!samplePosition?.visible||(width<700&&samplePosition.scrollY<80))failures.push(width+'px sample CTA does not reach its visible destination');
    for(const fmt of ['TABLE','CSV','XLSX','JSON']){
      const button=hero.getByRole('button',{name:fmt,exact:true});
      await button.click();
      if((await button.getAttribute('aria-pressed'))!=='true')failures.push(width+'px '+fmt+' toggle inactive after click');
      const size=await button.boundingBox();
      if(!size||size.width<44||size.height<44)failures.push(width+'px '+fmt+' target smaller than 44px');
    }
    await hero.getByRole('button',{name:'TABLE',exact:true}).click();
    const row=hero.getByRole('button',{name:/Card purchase/});
    if(await row.count()){await row.click();if(!await hero.locator('code').filter({hasText:'POS 8213 CARD / REF 7801 / RETAIL'}).isVisible())failures.push(width+'px row/source linkage failed')}
    if((await hero.locator('h1').count())!==1)failures.push(width+'px ambiguous hero headline');
    await page.screenshot({path:`/tmp/bankverto-home-${width}.png`,fullPage:true,animations:'disabled'});
    console.log('HERO',width,'sample formats and source evidence checked');
   }catch(e){failures.push(width+'px '+String(e.message||e))}
   finally{await page.close()}
  }
 }finally{await browser.close()}
 if(failures.length){console.error('BankVerto V2 browser QA FAILED\n'+failures.join('\n'));process.exitCode=1}else console.log('BankVerto V2 browser QA PASS: key public/auth/legal routes at 375, 390 and 1440px');
}
check().catch(e=>{console.error(e);process.exitCode=1});
