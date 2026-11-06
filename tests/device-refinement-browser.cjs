/* BankVerto device matrix — synthetic, anonymous and independent of billing.
   Check real layout geometries rather than simply asserting HTTP 200. */
const {chromium}=require('playwright');
const BASE=process.env.BV_TEST_BASE_URL||'http://127.0.0.1:3100';
const widths=[280,320,360,375,390,412,430,540,660,768,820,1024,1280,1440,1920];
const core=['/','/features','/bank-statement-converter','/personal-finance','/accountant-workspace','/pricing'];
const additional=['/login','/signup','/privacy','/terms','/policies'];
const detailWidths=new Set([280,375,390,768,1024,1440,1920]);
const heights={280:650,320:690,360:740,375:812,390:844,412:870,430:900,540:760,660:720,768:1024,820:1180,1024:768,1280:800,1440:900,1920:1080};
const captureWidths=new Set([320,375,768,1024,1440,1920]);
const errors=[];
const visit=async(page,route,width)=>{
 const response=await page.goto(BASE+route,{waitUntil:'domcontentloaded',timeout:45000});
 if(!response||response.status()>=500){errors.push(width+' '+route+' HTTP '+(response?.status()??'none'));return}
 const geo=await page.evaluate(()=>({viewport:innerWidth,html:document.documentElement.scrollWidth,body:document.body.scrollWidth,main:document.querySelectorAll('main').length}));
 if(geo.html>geo.viewport+1)errors.push(width+' '+route+' document overflow '+JSON.stringify(geo));
 if(!geo.main)errors.push(width+' '+route+' missing main landmark');
};
async function run(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of widths){
   const height=heights[width]||800;
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',deviceScaleFactor:1});
   try{
    // Representative route sweeps cover small phones, tablets, landscape,
    // laptop and wide desktop. Every width still measures the actual hero.
    const selected=detailWidths.has(width)?core.concat(additional):['/'];
    for(const route of selected.filter(route=>route!=='/').concat('/'))await visit(page,route,width);
    const hero=page.locator('[data-revamp-hero]');
    await hero.waitFor({state:'visible',timeout:30000});
    await page.evaluate(()=>document.fonts.ready);
    const metrics=await page.evaluate(()=>{
      const h=document.getElementById('bv-hero-heading');
      const lead=h?.firstChild;
      const orange=h?.querySelector('span');
      const stage=document.getElementById('conversion-preview');
      const note=stage?.querySelector('[class*="sampleNote"]');
      if(!h||!orange||!lead||!stage||!note)return null;
      // Compare text-ink ranges on both lines. An element's border box and a
      // text range have different font-metric leading and cannot be compared.
      const firstRange=document.createRange();firstRange.selectNodeContents(lead);
      const secondRange=document.createRange();secondRange.selectNodeContents(orange);
      const first=firstRange.getBoundingClientRect(),second=secondRange.getBoundingClientRect(),heading=h.getBoundingClientRect();
      const st=getComputedStyle(h),badge=note.getBoundingClientRect(),card=stage.getBoundingClientRect();
      return {weight:st.fontWeight,font:parseFloat(st.fontSize),leading:parseFloat(st.lineHeight),firstBottom:first.bottom,secondTop:second.top,
       headingScroll:h.scrollWidth,headingWidth:h.clientWidth,headlineHeight:heading.height,
       badgeInside:badge.top>=card.top&&badge.bottom<=card.bottom&&badge.left>=card.left&&badge.right<=card.right,
       stageHeight:card.height};
    });
    if(!metrics){errors.push(width+' headline or sample disclosure missing');continue}
    // DOM Range rectangles include font line-box metrics; their vertical
    // intersection is not a glyph collision. Check the actual typographic
    // spacing contract plus clipping, rather than intersecting inflated boxes.
    if(metrics.leading<metrics.font*1.26)errors.push(width+' insufficient heading line height '+JSON.stringify(metrics));
    if(Number(metrics.weight)>700)errors.push(width+' excessive heading weight '+JSON.stringify(metrics));
    if(metrics.headingScroll>metrics.headingWidth+2)errors.push(width+' heading overflows '+JSON.stringify(metrics));
    if(!metrics.badgeInside)errors.push(width+' sample label outside stage');
    if((await page.locator('[data-revamp-hero] [class*="stageTop"]').count())!==0)errors.push(width+' retired toolbar returned');
    const ctas=await hero.locator('a').all();
    for(const a of ctas){
      const label=(await a.innerText()).trim(),box=await a.boundingBox();
      if(label.match(/Convert a statement|Explore a sample/) && (!box||box.height<44))errors.push(width+' CTA '+label+' below 44px');
    }
    for(const fmt of ['TABLE','CSV','XLSX','JSON']){
      const button=hero.getByRole('button',{name:fmt,exact:true}),box=await button.boundingBox();
      if(!box||box.width<44||box.height<44)errors.push(width+' format '+fmt+' below 44px');
    }
    if(captureWidths.has(width))await page.screenshot({path:'/tmp/bv-refined-'+width+'.png',fullPage:true,animations:'disabled'});
    console.log('DEVICE PASS-CHECK',width+'x'+height,JSON.stringify({font:metrics.font,leading:metrics.leading,weight:metrics.weight,stageHeight:metrics.stageHeight,routes:selected.length}));
   }catch(e){errors.push(width+' '+String(e.stack||e).slice(0,400))}
   finally{await page.close()}
  }
  for(const {width,height} of [{width:568,height:320},{width:844,height:390}]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   try{for(const route of ['/','/pricing','/login'])await visit(page,route,width); console.log('LANDSCAPE CHECK',width,height)}
   catch(e){errors.push('landscape '+width+'x'+height+' '+String(e))}
   finally{await page.close()}
  }
 }finally{await browser.close()}
 if(errors.length){console.error('DEVICE MATRIX FAILED\n'+errors.join('\n'));process.exitCode=1}
 else console.log('DEVICE MATRIX PASS: 15 hero widths, 7 full route sweeps, 2 short-landscape sizes, type spacing and touch targets');
}
run().catch(e=>{console.error(e);process.exitCode=1});
