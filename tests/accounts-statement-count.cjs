const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

const filename='app/api/accounts/route.ts';
const code=fs.readFileSync(filename,'utf8');
const ast=ts.createSourceFile(filename,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
assert.equal(ast.parseDiagnostics.length,0,ast.parseDiagnostics.map(d=>d.messageText).join('; '));
assert(!code.includes('select("financial_account_id")'),
 'A document row scan is subject to truncation and cannot serve exact counts.');

async function scenario({accounts=[],counts={},countErrors={},accountError=null,planError=null,adminError=null,includeHealth=false,healthFailures=[]}={}){
 const healthCalls=[];
 const queries=[],workspaceId='personal-synthetic-workspace';
 let active=0,peak=0;
 const supabase={
  from(table){
   const state={table,fields:{},select:null,options:null};
   return {
    select(columns,options){state.select=columns;state.options=options;return this;},
    eq(key,value){state.fields[key]=value;return this;},
    order(){return this;},
    then(resolve,reject){
     queries.push({...state,fields:{...state.fields}});
     active++;peak=Math.max(peak,active);
     const result=table==='financial_accounts'?{data:accounts,error:accountError}
      :table==='documents'?{
        data:null,
        count:Object.hasOwn(counts,state.fields.financial_account_id)?counts[state.fields.financial_account_id]:0,
        error:countErrors[state.fields.financial_account_id]??null,
       }:{data:null,error:{message:'unexpected table'}};
     return Promise.resolve().then(()=>{active--;return result;}).then(resolve,reject);
    },
   };
  },
  rpc(name){
   if(name==='get_effective_personal_entitlements')return Promise.resolve({data:[{plan_code:'personal_pro'}],error:planError});
   if(name==='is_admin')return Promise.resolve({data:false,error:adminError});
   throw new Error('Unexpected RPC: '+name);
  },
 };
 const mocks={
  'next/server':{NextResponse:{json:(data,opts={})=>({status:opts.status??200,json:async()=>data})}},
  '@/lib/account-statement-health':{loadAccountStatementHealth:async(_s,w,id,currency)=>{
    healthCalls.push({w,id,currency});if(healthFailures.includes(id))throw Error('private detail');
    return {year:2026,through:'2026-10-31',missingMonths:['2026-05'],unknownPeriods:0,balance:'1.23',balanceDate:'2026-10-31',history:[{date:'2026-10-31',balance:'1.23'}]};
  }},
  '@/lib/personal-workspace-context':{personalWorkspaceContext:async()=>({
    s:supabase,user:{id:'synthetic-owner'},workspaceId,
  })},
  '@/lib/personal-accounts':{sweepUnassignedStatementsForAccount:async()=>0},
 };
 const mod=new Module(filename,module);mod.filename=filename;mod.paths=module.paths;
 const requireOriginal=mod.require.bind(mod);
 mod.require=(name)=>Object.hasOwn(mocks,name)?mocks[name]:requireOriginal(name);
 mod._compile(ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
 const response=await mod.exports.GET(includeHealth?new Request("https://example.invalid/api/accounts?include=statement-health"):new Request("https://example.invalid/api/accounts"));
 return {status:response.status,body:await response.json(),queries,peak,workspaceId,healthCalls};
}

(async()=>{
 const ids=Array.from({length:17},(_,i)=>'account-'+String(i+1));
 const accounts=ids.map(id=>({id,name:id,active:true}));
 const counts=Object.fromEntries(ids.map((id,i)=>[id,i===0?1457:i*3]));
 const {body,status,queries,peak,workspaceId}=await scenario({accounts,counts});
 assert.equal(status,200);
 assert.equal(body.accounts.length,17);
 assert.equal(body.accounts[0].statementCount,1457,
  'A statement history exceeding PostgREST row limits must be counted exactly');
 assert.deepEqual(body.accounts.map(x=>x.statementCount),ids.map(id=>counts[id]));
 const perAccount=queries.filter(q=>q.table==='documents');
 assert.equal(perAccount.length,17);
 assert(peak<=8,'Count queries must run in bounded batches');
 assert(perAccount.every(q=>q.select==='id'&&q.options?.head===true&&q.options?.count==='exact'),
  'Every count must use a head-only exact database count rather than reading private rows');
 assert(perAccount.every(q=>q.fields.workspace_id===workspaceId&&ids.includes(q.fields.financial_account_id)),
  'Every account count must be scoped to the owned workspace and one account');
 assert(!perAccount.some(q=>q.select==='financial_account_id'));
 const failed=await scenario({accounts:[{id:'account-1'}],countErrors:{'account-1':{message:'permission error'}}});
 assert.equal(failed.status,503);
 assert.match(failed.body.error,/counts could not be verified/i);
 const nullCount=await scenario({accounts:[{id:'account-1'}],counts:{'account-1':null}});
 assert.equal(nullCount.status,503);
 assert.match(nullCount.body.error,/counts could not be verified/i);
 const empty=await scenario();
 assert.equal(empty.status,200);assert.deepEqual(empty.body.accounts,[]);
 assert(!empty.queries.some(q=>q.table==='documents'),'Zero accounts require no count lookups');
 const accountsFailed=await scenario({accountError:{message:'private database error'}});
 assert.equal(accountsFailed.status,500);
 assert.doesNotMatch(accountsFailed.body.error,/private database error/);
 const capacityFailed=await scenario({accounts:[{id:'account-1'}],planError:{message:'unavailable'}});
 assert.equal(capacityFailed.status,200);
 assert.equal(capacityFailed.body.capacity.known,false,
  'Unknown plan access must never be represented as an unlimited active-account plan');
 const included=await scenario({accounts:[{id:'one',currency:'INR'},{id:'two',currency:'USD'}],includeHealth:true,healthFailures:['two']});
 assert.equal(included.status,200);assert.equal(included.body.accounts[0].statementHealth.balance,'1.23');assert.equal(included.body.accounts[0].statementHealth.history,undefined);
 assert.equal(included.body.accounts[1].statementHealth,null);assert.deepEqual(included.healthCalls.map(x=>x.currency),['INR','USD']);
 assert(included.healthCalls.every(x=>x.w===included.workspaceId));
 assert.equal((await scenario({accounts:[{id:'one'}]})).healthCalls.length,0);
 console.log('PASS exact personal account statement totals, workspace scoping, >1,000 rows, bounded batches, database errors and unknown plan capacity');
})().catch(error=>{console.error(error);process.exitCode=1});
