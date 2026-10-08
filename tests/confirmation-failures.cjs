const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const cases=[
 ['app/components/PersonalPlanning.tsx','remove',['record']],
 ['app/merchant-memory/MerchantMemoryTable.tsx','remove',[{id:'rule'}]],
 ['app/ca/team/page.tsx','remove',['member']],
 ['app/budgets/page.tsx','remove',['budget']],
 ['app/dashboard/DashboardLive.tsx','deleteDocument',['document']],
 ['app/components/StatementReviewActions.tsx','action',[true]],
 ['app/components/StatementCompleteness.tsx','review',[true,'2026-04-01','2027-03-31']],
 ['app/ca/ledger/page.tsx','remove',[{id:'mapping'}]],
];
function handler(file,name,context){
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let target;
 function find(node){if(ts.isFunctionDeclaration(node)&&node.name?.text===name)target=node;ts.forEachChild(node,find)}find(source);assert(target);
 const code=ts.transpileModule(target.getText(source),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 return new Function(...Object.keys(context),code+';return '+name)(...Object.values(context));
}
(async()=>{
 for(const [file,name,args] of cases){
  for(const failure of ['server','network','timeout']){
   let error='',message='',writes=0;
   const context={busy:false,saving:'',id:'',editing:'',accountId:'',documentId:'doc',query:'',suffix:'',reason:'',window:{location:{search:''}},reset:()=>writes++,router:{refresh:()=>writes++},fetch:async(_,options)=>{assert(options.signal,'request must have a time limit');if(failure==='network')throw Error('Network unavailable');if(failure==='timeout')throw new DOMException('Request timed out','TimeoutError');return {ok:false,json:async()=>({error:'Request rejected'})}},setError:v=>error=v,setActionError:v=>error=v,setMessage:v=>message=v};
   for(const setter of ['setBusy','setSaving','setDeletingId'])context[setter]=()=>{};
   for(const setter of ['setRefresh','setRules','setTeam','setBudgets','setDocs','setJobs','setItems','setEditing','setReason'])context[setter]=()=>writes++;
   assert.equal(await handler(file,name,context)(...args),false,file+' must keep failed confirmation open');assert(error,file+' must report failure');assert.equal(message,'');assert.equal(writes,0,file+' must not remove local rows or refresh after failure');
   context.fetch=async()=>({ok:true,json:async()=>({ok:true})});error='';assert.notEqual(await handler(file,name,context)(...args),false,file+' successful action must be able to close');
  }
 }
 console.log('PASS 8 confirmation handlers preserve failures and skip local mutations on server, network and timeout errors; successful actions close');
})().catch(error=>{console.error(error);process.exitCode=1});
