/* Focused real-browser accessibility regression for the public CA sample.
 * Uses only illustrative content and placeholder Supabase configuration.
 */
const {chromium}=require('playwright');

const BASE=process.env.BV_TEST_BASE_URL||'http://127.0.0.1:3100';
const widths=[320,375,768,1024,1440];
const errors=[];
function cssColor(value){
 const match=value.match(/rgba?\(([^)]+)\)/);
 if(!match)throw Error('Unexpected computed color '+value);
 return match[1].split(/[ ,/]+/).map(Number);
}
function luminance(rgb){
 const f=n=>{const c=n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4};
 return .2126*f(rgb[0])+.7152*f(rgb[1])+.0722*f(rgb[2]);
}
function contrast(fg,bg){
 const a=luminance(fg),b=luminance(bg);
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
async function main(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of widths){
   const page=await browser.newPage({viewport:{width,height:width<500?830:900},reducedMotion:'reduce',deviceScaleFactor:1});
   try{
    const response=await page.goto(BASE+'/accountant-workspace',{waitUntil:'domcontentloaded',timeout:45000});
    if(!response||response.status()>=500)throw Error('HTTP '+(response?.status()??'none'));
    const preview=page.locator('[aria-label="Illustrative CA client statement workspace"]');
    await preview.waitFor({state:'visible',timeout:30000});
    await page.evaluate(()=>document.fonts.ready);
    const data=await preview.evaluate(element=>{
      function effectiveBackground(el){
        let node=el;
        while(node){
          const rgb=getComputedStyle(node).backgroundColor;
          if(rgb && rgb!=='transparent' && !rgb.endsWith(', 0)') && !rgb.endsWith(' 0)'))return rgb;
          node=node.parentElement;
        }
        return 'rgb(255, 255, 255)';
      }
      const cases=[
        ['window title','[class*="windowIdentity"] strong',4.5],
        ['sample disclosure','[class*="windowTop"] > span',4.5],
        ['client name','[class*="caTitle"] h3',3],
        ['client label','[class*="caTitle"] small',4.5],
        ['sidebar selected','[class*="selectedClient"] span',4.5],
        ['sidebar section','[class*="sidebarLabel"]',4.5],
        ['metric value','[class*="caStats"] strong',3],
        ['metric caption','[class*="caStats"] small',4.5],
        ['statement filename','[class*="caTableRow"] > span',4.5],
        ['review badge','[class*="reviewBadge"]',4.5],
        ['checked badge','[class*="checkedBadge"]',4.5],
        ['review footer','[class*="caReviewNote"] > span',4.5],
      ];
      return {
        document:{width:document.documentElement.scrollWidth,viewport:innerWidth},
        previewRect:(()=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width}})(),
        samples:cases.map(([name,selector,min])=>{
          const target=element.querySelector(selector);
          if(!target)return {name,missing:true};
          const style=getComputedStyle(target),rect=target.getBoundingClientRect();
          return {name,min,foreground:style.color,background:effectiveBackground(target),fontSize:parseFloat(style.fontSize),visible:rect.width>0&&rect.height>0,text:target.textContent?.trim()};
        })
      };
    });
    if(data.document.width>data.document.viewport+1)errors.push(width+'px horizontal document overflow');
    if(data.previewRect.left< -1||data.previewRect.right>width+1)errors.push(width+'px CA preview clips outside screen');
    for(const sample of data.samples){
      if(sample.missing){ // Sidebar section labels collapse intentionally on phones.
       if(width<=520&&sample.name==='sidebar section')continue;
       errors.push(width+'px '+sample.name+' missing');continue;
      }
      if(!sample.visible){if(width<=520&&sample.name==='sidebar section')continue;errors.push(width+'px '+sample.name+' hidden');continue;}
      const ratio=contrast(cssColor(sample.foreground),cssColor(sample.background));
      if(ratio<sample.min)errors.push(width+'px '+sample.name+' contrast '+ratio.toFixed(2)+' < '+sample.min);
      if(['statement filename','window title'].includes(sample.name)&&sample.fontSize<12)errors.push(width+'px '+sample.name+' tiny '+sample.fontSize);
      console.log('CONTRAST',width,sample.name,ratio.toFixed(2)+':1',sample.text?.slice(0,42));
    }
    if([375,1024,1440].includes(width))await page.screenshot({path:'/tmp/bankverto-ca-preview-'+width+'.png',animations:'disabled',fullPage:true});
   }catch(e){errors.push(width+'px '+String(e))}
   finally{await page.close();}
  }
 }finally{await browser.close();}
 if(errors.length){console.error('CA PREVIEW CONTRAST FAILED:\n'+errors.join('\n'));process.exitCode=1}
 else console.log('CA PREVIEW CONTRAST PASS: readable sample at 320, 375, 768, 1024 and 1440 CSS pixels.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
