const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const heroPath='app/components/HomeV2Hero.tsx';
const homePath='app/components/HomeExperience.tsx';
const hero=read(heroPath),home=read(homePath);
const heroStyle=read('app/components/HomeV2Hero.module.css');
const homeStyle=read('app/components/HomeExperience.module.css');

function parseTsx(path){
 const text=read(path);
 const ast=ts.createSourceFile(path,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(ast.parseDiagnostics.length,0,`TSX syntax error in ${path}: ${ast.parseDiagnostics.map(d=>d.messageText).join('; ')}`);
 return ast;
}
const heroAst=parseTsx(heroPath);
parseTsx(homePath);

function literal(node){
 if(ts.isAsExpression(node)||ts.isParenthesizedExpression(node))return literal(node.expression);
 if(ts.isNumericLiteral(node))return Number(node.text);
 if(ts.isPrefixUnaryExpression(node)&&node.operator===ts.SyntaxKind.MinusToken)return -literal(node.operand);
 if(ts.isStringLiteral(node))return node.text;
 throw new Error('Sample property is not a static, auditable literal');
}
function syntheticRows(ast){
 let statement;
 function find(node){
  if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='transactions')statement=node.initializer;
  ts.forEachChild(node,find);
 }
 find(ast);
 assert(statement,'the hero must keep its explicit synthetic transactions');
 if(ts.isAsExpression(statement))statement=statement.expression;
 assert(ts.isArrayLiteralExpression(statement),'transactions should be statically reviewable');
 return statement.elements.map(item=>{
  assert(ts.isObjectLiteralExpression(item),'a sample row should be a literal');
  return Object.fromEntries(item.properties.map(property=>{
   assert(ts.isPropertyAssignment(property),'sample fields should be explicit');
   return [property.name.getText(ast),literal(property.initializer)];
  }));
 });
}
const rows=syntheticRows(heroAst);
assert(rows.length>=3,'the source-lineage demo needs several rows');
let running=70000;
for(const row of rows){
 assert.equal(typeof row.amount,'number');
 assert.equal(typeof row.narration,'string');
 assert.equal(typeof row.description,'string');
 assert.equal(typeof row.category,'string');
 running+=row.amount;
 assert.equal(running,row.balance,'sample running balances must reconcile exactly');
}
assert.equal(rows.at(-1).balance,102331,'visible closing balance must match the example');
assert(hero.includes('₹70,000.00')&&hero.includes('₹1,02,331.00'));

assert(hero.includes('SYNTHETIC SAMPLE · NO FILE PROCESSED'),'marketing cannot impersonate live OCR');
assert(hero.includes('Structured preview')&&!hero.includes('Verified view'),'illustration must not imply verified extraction');
assert(hero.includes('ORIGINAL BANK NARRATION'),'original narration must stay visible');
assert(hero.includes('onMouseEnter={()=>setSelected(index)}')&&hero.includes('onFocus={()=>setSelected(index)}'),'source linkage should react to pointer and keyboard focus');
assert(hero.includes('aria-pressed={index===selected}'),'selected source row should be exposed');
assert(hero.includes('role="group" aria-label="Choose synthetic sample output format"'),'the format choice needs an accessible group');
assert(hero.includes('aria-controls="bv-sample-output"'),'format controls must identify the sample preview');
assert(heroStyle.includes('.paperRows p:not(.paperCurrent){display:none}'),'mobile source preview must track the selected row, never the first row');
assert(!heroStyle.includes('.paperRows p:not(:first-child){display:none}'),'regression: fixed-first-row mobile presentation');
assert(heroStyle.includes('.paperMeta:last-child{display:flex'),'mobile source must retain closing balance');
assert(heroStyle.includes('.outputTable button:focus-visible'),'keyboard selection needs a clear focus outline');
assert(hero.includes('tabIndex={0} aria-label={format+" sample, scroll to read all fields"}'),'code sample must be keyboard-scrollable');
assert(heroStyle.includes('.rowDescription strong{font-size:12px;font-weight:750;line-height:1.25;overflow-wrap:anywhere}'),'sample transaction names must wrap rather than truncate');
assert(heroStyle.includes('animation:heroReveal var(--duration-sheet-in)')&&!heroStyle.includes('fadeOnly'),'hero respects shared timing and fully disables reduced motion');

assert(home.includes('className={styles.trustStrip}'),'homepage should communicate source review near the hero');
assert(home.includes('href="/privacy#statement-processing"'),'retention/processing details must be discoverable');
assert(home.includes('Synthetic statement · illustration only'));
assert(home.includes('Synthetic CA workspace · illustration only'));
assert(home.includes('Original Bank Narration')&&home.includes('Transaction Description'),'transaction label meanings should match the product vocabulary');
assert(home.includes('freePlanAllowance(personalFree)')&&home.includes('freePlanAllowance(caFree)'),'free-tier numbers still come from live catalog');
assert(homeStyle.includes('.trustStrip ul{'),'trust strip should be flat and responsive');
assert(homeStyle.includes('.featureRows>li:first-child{border-top:1px'),'task lists should use dividers rather than stacked feature cards');
assert(!homeStyle.includes('.windowBar i{'),'decorative faux-window dots should be removed');
assert(homeStyle.includes('@media(max-width:660px)'),'phone treatment must remain explicit');

assert(hero.includes('Bank statements<span>to records you can review.</span>'),'Hero should state the reviewable-record outcome without format clutter');
assert(home.includes('role="group" aria-labelledby="workspace-heading"')&&home.includes('href="/personal-finance"')&&home.includes('href="/accountant-workspace"'),'Homepage workspace chooser must be a named group with distinct real Personal / CA routes');
assert(heroStyle.includes('.headline span:after')&&!hero.includes('workspaceRoutes'),'Keep the editorial hero hierarchy separate from the workspace chooser');
assert(homeStyle.includes('.audiences{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'),'Workspace choices should form a clear two-path comparison');
for(const chapter of ['01 / CONVERSION WORKFLOW','02 / TRANSACTION REVIEW','03 / PRACTICE DESK','04 / SUPPORTED SOURCES']){
 assert(home.includes(chapter),'Homepage chapters should be visibly organized: '+chapter);
}
assert(homeStyle.includes('.sectionIndex{display:inline-flex'),'Editorial section labels must be styled');
assert(homeStyle.includes('.audiences article+article{border-left:1px solid var(--line)}'),'Workspace comparison should use a unified flat panel');
assert(homeStyle.includes('.audiences article+article{border-left:0;border-top:1px solid var(--line)}'),'Workspace panel must stack accessibly on phones');
assert(home.includes('Manual export options and client limits depend on the CA plan'),'CA chooser should qualify manual exports and client limits');

assert(hero.includes('aria-label="Previous source row"')&&hero.includes('aria-label="Next source row"'),'source evidence must remain navigable in every preview format');
assert(hero.includes('disabled={selected===0}')&&hero.includes('disabled={selected===transactions.length-1}'),'source navigation must stop at sample boundaries');
assert(hero.includes('formatRupees(transactions[selected].balance)'),'selected running balance must derive from the same sample row');
assert(heroStyle.includes('width:44px;height:44px')&&heroStyle.includes('.evidenceToolbar button{transition:none}'),'evidence controls need touch targets and reduced motion');
console.log('PASS premium homepage source integrity, TSX syntax, mobile evidence selection, honest samples, numeric balance chain and design-system contracts');
