/* Browser proof of rendered shared pricing UI with local catalog fixtures.
 * No billing API, payment provider, customer record, or real purchase is touched. */
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {render}=require('./pricing-system.cjs');
const root=path.join(__dirname,'..');
const cssFiles=[
 'app/globals.css','app/styles/product-core-1.css','app/styles/product-core-2.css',
 'app/styles/product-core-3.css','app/styles/workspace-design.css',
 'app/styles/system/components.css','app/styles/system/responsive.css',
 'app/styles/ca-workspace-layout.css','app/styles/ca-billing-refinement.css',
 'app/styles/pricing-system.css'
];
const css=cssFiles.map(p=>fs.readFileSync(path.join(root,p),'utf8')).join('\n');
const widths=[320,375,390,660,768,1024,1440];
const scenarios=[
 {name:'public-personal',props:{},query:''},
 {name:'public-ca',props:{},query:'family=ca'},
 {name:'workspace-personal',props:{lockedFamily:'personal',currentPlanCode:'personal_plus'}},
 {name:'workspace-ca',props:{lockedFamily:'ca',lockedWorkspaceId:'practice-1',currentPlanCode:'ca_solo'}}
];
const issues=[];
function html(markup,workspace){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
 '<style>'+css+'</style><style>html,body{margin:0;min-width:0;background:#fbf7f0;color:#28231f}'+
 '.test-frame{width:min(calc(100% - 28px),1180px);margin:36px auto;padding:0 0 50px;min-width:0}'+
 '.test-frame.workspace-upgrade{width:min(calc(100% - 28px),950px)}'+
 '*,*::before,*::after{box-sizing:border-box}</style></head><body><div class="'+(workspace?'has-persistent-nav':'pricing-shell')+'">'+
 '<main class="test-frame '+(workspace?'workspace-upgrade':'')+'"><h1 style="font-size:27px;margin:0 0 30px">Plans & pricing</h1>'+
 markup+'</main></div></body></html>';
}
function rgb(x){const m=x.match(/rgba?\(([^)]+)\)/);if(!m)return null;return m[1].split(/[ ,/]+/).map(Number).slice(0,3)}
function contrast(a,b){const f=ary=>{const v=ary.map(t=>{const c=t/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};const x=f(a),y=f(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
async function inspect(page,label,width){
 const geo=await page.evaluate(()=>{
  const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width,height:r.height}};
  const grid=document.querySelector('.pricing-plan-grid');
  const cards=[...document.querySelectorAll('.pricing-plan')];
  const actions=[...document.querySelectorAll('.pricing-plan-action .btn, .page-pack-action')];
  const headline=[...document.querySelectorAll('.plan-name')];
  const colors=['.plan-name','.plan-audience','.pricing-allowances span','.plan-price','.pricing-results-head h3']
   .map(selector=>{
    const el=document.querySelector('.pricing-system '+selector);if(!el)return {selector,missing:true};
    let bg=el,bgc='';
    while(bg){const color=getComputedStyle(bg).backgroundColor;if(color&&!/rgba?\(0, 0, 0, 0\)/.test(color)&&color!=='transparent'){bgc=color;break}bg=bg.parentElement}
    return {selector,foreground:getComputedStyle(el).color,background:bgc||'rgb(255,255,255)'}
   });
  return {documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,grid:rect(grid),cards:cards.map(rect),actions:actions.map(rect),headings:headline.map(el=>({clientWidth:el.clientWidth,scrollWidth:el.scrollWidth})),colors};
 });
 if(geo.documentWidth>width+1)issues.push(label+' '+width+'px document overflow: '+geo.documentWidth);
 if(geo.cards.length===0)issues.push(label+' '+width+'px missing plan cards');
 for(const [i,c]of geo.cards.entries())if(c.x< -2||c.right>width+2||c.width<215)issues.push(label+' '+width+'px card '+i+' clipped or too narrow '+JSON.stringify(c));
 for(const [i,b]of geo.actions.entries())if(b.height<44)issues.push(label+' '+width+'px CTA '+i+' height '+b.height);
 for(const [i,h]of geo.headings.entries())if(h.scrollWidth>h.clientWidth+1)issues.push(label+' '+width+'px plan title '+i+' overflows');
 for(const c of geo.colors){if(c.missing){issues.push(label+' missing '+c.selector);continue}const a=rgb(c.foreground),b=rgb(c.background);if(a&&b){const ratio=contrast(a,b);if(ratio<4.5)issues.push(label+' '+width+'px '+c.selector+' low contrast '+ratio.toFixed(2))}}
 console.log('PRICING BROWSER',label,width,'cards',geo.cards.length,'overflow',geo.documentWidth-width);
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of widths){
   for(const scenario of scenarios){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    try{
     const markup=render(scenario.props,scenario.query);
     await page.setContent(html(markup,Boolean(scenario.props.lockedFamily)),{waitUntil:'domcontentloaded'});
     await inspect(page,scenario.name,width);
     if([375,1440].includes(width))await page.screenshot({path:'/tmp/bv-pricing-'+scenario.name+'-'+width+'.png',fullPage:true,animations:'disabled'});
    }catch(e){issues.push(scenario.name+' '+width+'px exception '+String(e))}
    finally{await page.close()}
   }
  }
 }finally{await browser.close()}
 if(issues.length){console.error('PRICING BROWSER FAILED\n'+issues.join('\n'));process.exitCode=1}
 else console.log('PRICING BROWSER PASS: 28 catalog-rendered surface/width combinations, touch targets and contrast');
})().catch(e=>{console.error(e);process.exitCode=1});
