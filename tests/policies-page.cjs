const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
let user=null,result={data:null,error:null},queries=[];
const Acceptance=()=>null;
const file='app/(app)/policies/page.tsx',m=new Module(file,module);
m.filename=file;m.paths=module.paths;
const original=m.require.bind(m);
m.require=name=>{
 if(name==='next/link'||name==='@/app/components/Brand'||name==='@/app/components/ActionIcon')return{default:()=>null};
 if(name==='@/app/components/PolicyAcceptance')return{default:Acceptance};
 if(name==='@/lib/legal-policy')return{TERMS_VERSION:'current-terms',PRIVACY_VERSION:'current-privacy'};
 if(name==='@/lib/supabase/server')return{createClient:async()=>({
  auth:{getUser:async()=>({data:{user}})},
  from:table=>{queries.push(['from',table]);return{
   select:columns=>{queries.push(['select',columns]);return{
    eq(column,value){queries.push(['eq',column,value]);return this},
    maybeSingle:async()=>result
   }}
  }}
 })};
 return original(name);
};
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
 module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX
}}).outputText,file);
function elements(value,found=[]){
 if(Array.isArray(value)){for(const item of value)elements(item,found)}
 else if(value&&typeof value==='object'&&value.props){found.push(value);elements(value.props.children,found)}
 return found;
}
(async()=>{
 let tree=elements(await m.exports.default());
 assert.equal(queries.length,0,'public visitors must not query acceptance records');
 assert(!tree.some(x=>x.type===Acceptance),'visitors cannot record acceptance');
 for(const href of ['/terms','/privacy','/terms#refunds','/cookies','/contact'])
  assert(tree.some(x=>x.props.href===href),'policy directory link: '+href);
 assert(tree.some(x=>x.props.href==='/login?next=/policies'),'sign-in returns to Policies');
 user={id:'current-user'};
 tree=elements(await m.exports.default());
 assert.deepEqual(queries,[
  ['from','legal_acceptances'],['select','accepted_at'],
  ['eq','user_id','current-user'],['eq','terms_version','current-terms'],
  ['eq','privacy_version','current-privacy']
 ],'only this user and current policy revisions may be read');
 assert.equal(tree.find(x=>x.type===Acceptance).props.acceptedAt,undefined);
 result={data:{accepted_at:'2026-10-20T12:00:00Z'},error:null};
 tree=elements(await m.exports.default());
 assert.equal(tree.find(x=>x.type===Acceptance).props.acceptedAt,result.data.accepted_at);
 result={data:null,error:{message:'unavailable'}};
 tree=elements(await m.exports.default());
 assert(tree.some(x=>x.props.role==='alert'),'read failures remain visible');
 assert(!tree.some(x=>x.type===Acceptance),'read failure must not request repeat acceptance');
 console.log('PASS public policy links, private current-user acceptance, recorded date and unavailable state');
})().catch(e=>{console.error(e);process.exitCode=1});
