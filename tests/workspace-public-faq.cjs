const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const icon=()=>null,link=({children,...rest})=>React.createElement('a',rest,children);
function compile(file,mocks={}){
 const mod=new Module(file,module);mod.paths=module.paths;
 const original=mod.require.bind(mod);
 mod.require=name=>Object.hasOwn(mocks,name)?mocks[name]:name.endsWith('.css')?{default:{}}:original(name);
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}});
 assert.equal(out.diagnostics.length,0);mod._compile(out.outputText,file);return mod.exports;
}
const common={'next/link':{default:link},'lucide-react':new Proxy({},{get:()=>icon})};
const journeys=compile('app/components/FeatureJourneys.tsx',{...common,'./BenefitReveal':{default:({text})=>React.createElement('h2',null,text)}});
const seo=compile('lib/seo.ts'),catalog=compile('lib/public-product-pages.ts');
const landing=compile('app/components/FeatureLanding.tsx',{...common,'./Brand':{default:icon},'./PublicWorkspacesMenu':{default:icon},'./FeatureJourneys':journeys,'next/headers':{headers:async()=>({get:()=> 'synthetic-nonce'})},'@/lib/seo':seo,'@/lib/personal-finance-topics':{subscriptionTracker:{path:'/personal-finance/subscription-tracker'},aiMoneyAssistant:{path:'/personal-finance/ai-money-assistant'}}});
(async()=>{for(const page of catalog.publicProductPages){
 const personal=page.slug==='personal-finance';
 const html=renderToStaticMarkup(await landing.default({page,kind:personal?'personal':'ca'}));
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.match(html,personal?/<h1[^>]*>Understand spending\.<em>Plan month by month\.<\/em>/:/<h1[^>]*>CA workspace for <em>client bank statements\.<\/em>/);
 const levels=[...html.matchAll(/<h([1-6])\b/g)].map(m=>Number(m[1])); assert(levels.every((level,i)=>i===0||level<=levels[i-1]+1),levels.join(','));
 const script=html.match(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s);assert(script);assert(script[0].includes('nonce="synthetic-nonce"'));
 const graph=JSON.parse(script[1])['@graph'];
 const faq=graph.find(n=>n['@type']==='FAQPage');
 const details=[...html.matchAll(/<details>(.*?)<\/details>/gs)].map(m=>m[1]);
 assert.equal(faq.mainEntity.length,details.length);
 for(let i=0;i<details.length;i++){const x=faq.mainEntity[i],escape=s=>renderToStaticMarkup(React.createElement('span',null,s)).slice(6,-7);
 assert(details[i].includes(escape(x.name)));assert(details[i].includes(escape(x.acceptedAnswer.text)));assert.equal(x.acceptedAnswer.text,page.sections[i][1]);}
 console.log('PASS '+page.slug+': one keyword heading, nonce-bound JSON-LD and matching '+details.length+' visible FAQs');
}})().catch(e=>{console.error(e);process.exitCode=1});
