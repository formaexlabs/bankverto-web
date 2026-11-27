const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
async function verify(serverStatus){
 let states=[],cursor=0,requests=[];
 const react={useState(initial){const index=cursor++;if(!(index in states))states[index]=initial;return[states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value}];}};
 const jsx=(_type,props)=>({type:_type,props:props||{}});
 const mod=new Module('app/(app)/admin/SupportInbox.tsx',module);mod.paths=module.paths;
 mod.require=name=>{
  if(name==='react')return react;
  if(name==='react/jsx-runtime')return{jsx,jsxs:jsx};
  if(name==='@/lib/support-deadlines')return{supportDeadlines:()=>({})};
  if(name==='@/lib/display-date')return{formatDateTime:()=>''};
  throw Error('Unexpected import '+name);
 };
 const originalFetch=global.fetch;
 global.fetch=async(_url,init={})=>{requests.push(init.method||'GET');return{ok:true,json:async()=>init.method==='POST'?{messageId:'reply'}:{messages:[],status:serverStatus}}};
 try{
  mod._compile(ts.transpileModule(fs.readFileSync('app/(app)/admin/SupportInbox.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,'app/(app)/admin/SupportInbox.tsx');
  const render=()=>{cursor=0;return mod.exports.default({items:[{id:'ticket',kind:'support',status:'open',created_at:'2026-10-20',message:'Synthetic fixture'}]})};
  function nodes(node){if(Array.isArray(node))return node.flatMap(nodes);if(!node||typeof node!=='object')return[];return[node,...nodes(node.props?.children)];}
  function text(node){if(Array.isArray(node))return node.map(text).join('');if(node&&typeof node==='object')return text(node.props?.children);return node==null?'':String(node)}
  let tree=render();nodes(tree).find(n=>n.type==='button'&&text(n).includes('support ·')).props.onClick();
  await new Promise(setImmediate);tree=render();
  nodes(tree).find(n=>n.type==='textarea').props.onChange({target:{value:'Synthetic response'}});tree=render();
  nodes(tree).find(n=>n.type==='button'&&text(n)==='Send reply').props.onClick();
  await new Promise(setImmediate);tree=render();
  assert.equal(states[0][0].status,serverStatus,'reply must use persisted status, including owner-as-requester');
  assert.ok(nodes(tree).some(n=>n.type==='button'&&text(n).includes(serverStatus.replaceAll('_',' '))));
  assert.deepEqual(requests,['GET','POST','GET']);
  assert.ok(text(tree).includes((['open','in_progress'].includes(serverStatus)?'1':'0')+' active'));
 }finally{global.fetch=originalFetch}
}
(async()=>{await verify('open');await verify('in_progress');await verify('resolved');console.log('PASS inbox reply displays authoritative status for owner, customer and concurrent status changes')})().catch(e=>{console.error(e);process.exitCode=1});
