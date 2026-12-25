const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(file,mocks={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 mod.require=name=>mocks[name]||require(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;
}
const catalog=compile('lib/ca-plan-catalog.ts');
const intake=compile('lib/ca-bulk-upload.ts',{'@/lib/ca-plan-catalog':catalog});

// 1. Retired or hard-coded plan labels must not appear in CA upload / upgrade surfaces.
const retired=/CA Starter|CA Free Trial|CA Solo\b|CA Firm\b|isPaidPlan|Paid Plan/;
for(const file of ['app/(app)/ca/upload/page.tsx','app/(app)/ca/upgrade/page.tsx','app/(app)/ca/upgrade/UpgradeClient.tsx','app/(app)/ca/clients/page.tsx','app/(app)/ca/CAClientsOverviewClient.tsx','app/(app)/upload/UploadClient.tsx','lib/upload-allowance.ts','app/api/upload/prepare/route.ts','app/api/upload/route.ts']){
 const text=fs.readFileSync(file,'utf8');
 assert(!retired.test(text),`${file} hard-codes a plan label or generic paid-plan check: ${(text.match(retired)||[])[0]}`);
}
assert.deepEqual([...catalog.CA_PLAN_CODES],['ca_free','ca_solo','ca_practice','ca_firm']);
assert.equal(catalog.CA_BULK_UPLOAD_FEATURE,'ca_bulk_upload');

// 2. Names, prices, limits and feature lists come from catalog rows, whatever they are called.
const rows=[
 {code:'ca_solo',name:'Alpha',amount_inr_paise:69900,client_limit:20,page_limit:800,upload_limit:50,features:['ca_bulk_upload','custom_rules']},
 {code:'ca_solo_annual',name:'Alpha',amount_inr_paise:699000,features:['all_solo']},
 {code:'ca_practice',name:'Beta',amount_inr_paise:179900,client_limit:75,page_limit:3000,upload_limit:200,features:['all_solo','priority_processing']},
 {code:'ca_firm',name:'Gamma',amount_inr_paise:399900,client_limit:250,page_limit:8000,upload_limit:600,features:['all_practice','higher_processing_priority']},
];
const tiers=catalog.buildCAUpgradeTiers(rows);
assert.deepEqual(tiers.map(t=>t.name),['Alpha','Beta','Gamma']);
assert.equal(tiers[0].monthly,'₹699');assert.equal(tiers[0].yearly,'₹6,990');assert.equal(tiers[1].yearly,null);
assert(tiers[0].features.includes('Up to 20 active clients')&&tiers[0].features.includes('800 pages / month'));
for(const tier of tiers)assert(tier.features.some(f=>/Bulk upload/.test(f)),tier.name+' lists bulk upload');
assert(!tiers[0].features.some(f=>/queue/.test(f)));
assert(tiers[1].features.includes('Priority extraction queue'));
assert(tiers[2].features.includes('Highest-priority extraction queue')&&!tiers[2].features.includes('Priority extraction queue'),'Firm inherits Practice priority and adds the higher class');
assert.deepEqual(catalog.buildCAUpgradeTiers(null),[]);
assert.deepEqual(catalog.buildCAUpgradeTiers([{code:'ca_solo',name:' ',features:[]}]),[]);
assert.equal(catalog.baseCAPlanCode('ca_firm_annual'),'ca_firm');assert.equal(catalog.baseCAPlanCode('personal_pro'),null);
assert.equal(catalog.caPlanIncludesBulkUpload('ca_free',['ca_bulk_upload','all_solo']),false,'ca_free never inherits bulk upload');
assert.deepEqual(catalog.parseCAPlanCatalog(rows).map(e=>[e.code,e.name,e.bulkUpload]),[['ca_solo','Alpha',true],['ca_practice','Beta',true],['ca_firm','Gamma',true]]);

// 3. Server-side enforcement is fail-closed and entitlement based.
function db({entitled=false,rpcError=null,inFlight=[],docsError=null}={}){
 const calls=[];
 return {calls,rpc:async(name,args)=>{calls.push([name,args]);return {data:entitled,error:rpcError}},
  from:table=>{assert.equal(table,'documents');const q={select:()=>q,eq:()=>q,in:()=>q,gte:()=>q,neq:()=>q,limit:async()=>({data:inFlight,error:docsError})};return q}};
}
const base={userId:'u',workspaceId:'w',planCode:'ca_solo',batchSize:1,documentId:'d',resuming:false};
(async()=>{
 const check=(client,patch={})=>intake.checkCABulkIntake(client,{...base,...patch});
 const entitled=db({entitled:true});
 assert.equal(await check(entitled,{batchSize:30}),null,'entitled workspaces may batch');
 assert.deepEqual(entitled.calls,[['has_plan_feature',{p_user_id:'u',p_workspace_id:'w',p_feature_key:'ca_bulk_upload'}]]);
 let denied=await check(db(),{batchSize:2});assert.equal(denied.status,403);assert.equal(denied.body.code,'bulk_upload_not_included');
 assert.equal(await check(db()),null,'one statement is allowed');
 denied=await check(db({inFlight:[{id:'other'}]}));assert.equal(denied.status,409);assert.equal(denied.body.code,'single_upload_in_progress');
 assert.equal(await check(db({inFlight:[{id:'other'}]}),{resuming:true}),null,'resuming an upload is not a new one');
 denied=await check(db({docsError:{message:'x'}}));assert.equal(denied.status,503,'unverifiable state fails closed');
 denied=await check(db({rpcError:{message:'down'}}),{batchSize:5});assert.equal(denied.status,403,'a failed entitlement lookup is not an entitlement');
 assert.equal(await check(db(),{planCode:'personal_plus'}),null,'personal plans are outside this gate');
 assert.equal(await check(db(),{planCode:undefined}),null);
 assert.equal(intake.declaredBatchSize(5),5);for(const bad of [0,-1,31,1.5,'3',null,undefined,NaN])assert.equal(intake.declaredBatchSize(bad),1);
 assert.equal(await catalog.hasCABulkUpload({rpc:async()=>{throw Error('offline')}},'u','w'),false);
 assert.equal(await catalog.hasCABulkUpload({rpc:async()=>({data:'true',error:null})},'u','w'),false,'only boolean true counts');
 assert.equal(await catalog.hasCABulkUpload(entitled,'','w'),false);

 // Both upload entry points enforce it before any storage or quota work.
 for(const file of ['app/api/upload/prepare/route.ts','app/api/upload/route.ts']){
  const text=fs.readFileSync(file,'utf8');
  assert(text.includes('checkCABulkIntake('),file+' enforces the CA bulk entitlement');
 }
 const prepare=fs.readFileSync('app/api/upload/prepare/route.ts','utf8');
 assert(prepare.indexOf('checkCABulkIntake(')<prepare.indexOf('createSignedUploadUrl'),'checked before a signed URL is issued');
 const legacy=fs.readFileSync('app/api/upload/route.ts','utf8');
 assert(legacy.indexOf('checkCABulkIntake(')<legacy.indexOf("rpc('prepare_account_consented_statement_upload'"),'checked before the quota is reserved');
 const migration=fs.readFileSync('database/supabase/migrations/20261220162835_phase4_ca_scale_and_priority_classes.sql','utf8');
 assert(/ca_bulk_upload/.test(migration)&&/ca_solo/.test(migration),'the entitlement is defined in the catalog migration');
 console.log('PASS CA plan catalog contract: no retired plan labels, catalog-derived tiers and fail-closed ca_bulk_upload enforcement');
})().catch(e=>{console.error(e);process.exitCode=1});
