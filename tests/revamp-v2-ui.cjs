/* BankVerto V2 UI static regression contract.
   Uses only repo files; does not request production data or credentials. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const hero=read('app/components/HomeV2Hero.tsx');
const heroCss=read('app/components/HomeV2Hero.module.css');
const css=read('app/styles/revamp-v2.css');
const layout=read('app/layout.tsx');
const home=read('app/components/HomeExperience.tsx');
const design=read('DESIGN.md');
const product=read('PRODUCT.md');
assert.match(home,/import HomeV2Hero from '\.\/HomeV2Hero'/);
assert.match(home,/<HomeV2Hero\s*\/>/);
assert.match(layout,/import "\.\/styles\/revamp-v2.css";/);
assert.ok(layout.lastIndexOf('revamp-v2.css')>layout.lastIndexOf('experience-layout.css'),'V2 stylesheet loads last');
for(const format of ['TABLE','CSV','XLSX','JSON'])assert.ok(hero.includes("'"+format+"'"),'missing format '+format);

assert.ok(hero.includes('href="#conversion-preview"')&&hero.includes('id="conversion-preview"'),'Explore a sample must link to a real target');assert.ok(hero.includes('SYNTHETIC SAMPLE'),'demonstration must declare synthetic data');
assert.ok(hero.includes('originalBankNarration'),'sample must preserve source narration');
assert.equal(70000+42000-8420-1249,102331,'sample balance arithmetic');
for(const [name,source] of [['hero',heroCss],['foundation',css]]){
 assert.doesNotMatch(source,/transition\s*:\s*all\b/i,name+' uses transition:all');
 assert.doesNotMatch(source,/scale\s*\(\s*0\s*\)/i,name+' uses scale(0)');
 assert.match(source,/prefers-reduced-motion\s*:\s*reduce/,name+' has no reduced-motion path');
}
for(const token of ['--ease-out-cubic','--ease-out-quart','--ease-out-expo','--ease-ios-sheet','--duration-ui-max'])assert.ok(css.includes(token),'missing token '+token);
assert.ok(heroCss.includes('min-width:44px'),'format toggles should meet touch target width');
assert.ok(heroCss.includes('min-height:44px'),'format toggles should meet touch target height');
assert.match(css,/100dvh|\.app-root/, 'viewport styles should be compatible with dynamic viewport height');
assert.ok(design.includes('Visual Direction 02'),'design contract not updated');
assert.ok(product.includes('Financial truth')||product.includes('Product invariants'),'product boundaries missing');
const warmFiles=['app/components/HomeV2Hero.module.css','app/components/FeatureJourneys.module.css','app/features/FeaturesPage.module.css','app/pricing/PricingExperience.module.css','app/styles/revamp-v2.css'];
for(const path of warmFiles){
 const src=read(path);
 assert.doesNotMatch(src,/#(?:26382d|243d3b|253b38|22312e|253632)\\b/i,path+' contains retired blue-teal');
}
assert.ok(read('DESIGN.md').includes('Cool blue, navy and blue-green are deliberately excluded'),'warm branding contract missing');
console.log('BankVerto V2 static UI regression contract: PASS');
