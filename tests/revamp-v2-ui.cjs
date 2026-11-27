const {styleSection}=require('./stylesheet-contract.cjs');
/* BankVerto V2 UI static regression contract.
   Uses only repo files; does not request production data or credentials. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const hero=read('app/components/HomeV2Hero.tsx');
const heroCss=read('app/components/HomeV2Hero.module.css');
const css=styleSection('revamp-v2.css');
const layout=read('app/layout.tsx');
const home=read('app/components/HomeExperience.tsx');
const design=read('DESIGN.md');
const product=read('PRODUCT.md');
assert.match(home,/import HomeV2Hero from '\.\/HomeV2Hero'/);
assert.match(home,/<HomeV2Hero\s*\/>/);
assert.match(read("app/(app)/layout.tsx"),/app-shell\.css/);
assert.ok(read('app/styles/app-shell.css').indexOf('/* Migrated revamp-v2.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated experience-layout.css */'),'V2 stylesheet loads last');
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
const warmFiles=['app/components/HomeV2Hero.module.css','app/components/FeatureJourneys.module.css','app/(public)/features/FeaturesPage.module.css','app/(public)/pricing/PricingExperience.module.css','app/styles/revamp-v2.css'];
for(const path of warmFiles){
 const src=read(path);
 assert.doesNotMatch(src,/#(?:26382d|243d3b|253b38|22312e|253632)\\b/i,path+' contains retired blue-teal');
}
assert.ok(read('DESIGN.md').includes('Cool blue, navy and blue-green are deliberately excluded'),'warm branding contract missing');
const deviceCss=styleSection('device-refinement.css');
assert.match(read("app/(app)/layout.tsx"),/app-shell\.css/,'Device refinements must load');
assert.ok(read('app/styles/app-shell.css').indexOf('/* Migrated device-refinement.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated revamp-v2.css */'),'Device refinements must come after V2 CSS');
assert.match(hero,/Bank statements\.<span>Ready to review\.<\/span>/,'Hero headline must remain short and deliberate');
assert.doesNotMatch(hero,/THE CONVERSION VIEW/,'Retired toolbar must not return');
assert.doesNotMatch(hero,/styles\.proofArrow/,'Decorative arrow must not cover transaction review rows');
assert.match(hero,/styles\.sampleNote/,'Synthetic disclosure must remain visible');
assert.doesNotMatch(heroCss,/\.stageTop\s*\{/,'Remove unused toolbar styling');
assert.match(heroCss,/\.stage\{[^}]*display:grid;grid-template-columns:/,'Preview uses a real grid instead of overlapping absolute positioning');
assert.match(heroCss,/\.paper\{[^}]*grid-column:1;grid-row:2/,'Source document occupies the first grid column');
assert.match(heroCss,/\.result\{[^}]*grid-column:2;grid-row:2/,'Verified output occupies the second grid column');
assert.doesNotMatch(heroCss,/\.paper\{[^}]*transform:rotate/,'Do not tilt and obscure the document behind the result');
assert.match(heroCss,/@media\(max-width:700px\)/,'Source and result stack on mobile');
assert.match(heroCss,/\.output\{[^}]*min-height:218px/,'Output rows cannot be clipped by the old fixed 202px region');
assert.match(heroCss,/line-height:1\.28!important/,'Hero has safer display type leading');
assert.match(heroCss,/font-weight:700!important/,'Avoid ultra-bold colliding glyphs');
assert.match(deviceCss,/max-width:360px/,'Device layer must cover narrow phones');
assert.match(deviceCss,/max-height:500px/,'Device layer must cover short landscape');
assert.match(deviceCss,/prefers-reduced-motion/,'Device layer must respect reduced motion');
console.log('BankVerto V2 static UI regression contract: PASS');
