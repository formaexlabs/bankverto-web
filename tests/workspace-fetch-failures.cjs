const fs=require('node:fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
const read=path=>fs.readFileSync(path,'utf8');

const files=['app/(app)/accounts/AccountsClient.tsx','app/(app)/ca/clients/page.tsx','app/(app)/ca/reconciliation/ReconciliationView.tsx'];
for(const path of files){
 const source=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,
  path+' invalid TSX: '+source.parseDiagnostics.map(x=>x.messageText).join('; '));
}
const account=read(files[0]),clients=read(files[1]),recon=read(files[2]);
assert(account.includes('const [accountsReady,setAccountsReady]=useState(initial!==null)'),
 'Account list readiness must be independent of the action error banner');
assert(account.includes('setAccounts([]);setCapacity(undefined);setAccountsReady(false);'),
 'Failed account lookup must clear stale rows and unknown capacity');
assert(account.includes('signal:controller.signal')&&account.includes('request.current?.abort()'),
 'Account loads must abort stale requests');
assert(account.includes('!accountsReady?<div className="empty-state"'),
 'Unknown accounts must not be presented as an empty bank list');
assert(account.includes('if(saving||loading||!accountsReady||!capacityReady||atCapacity)return'),
 'A missing account-capacity decision must block account creation');
assert(account.includes('accountsReady&&!capacityReady&&<p className="status warn"'),
 'Plan-capacity failure must be explained rather than implying unlimited accounts');
assert(account.includes('saving||loading||!accountsReady||!capacityReady||atCapacity'),
 'Creating an account requires verified account/plan data');
assert(clients.includes('getPracticeStatus(supabase, workspaceId)')&&clients.includes('Create CA Workspace'),
 'CA clients server page uses authenticated workspace lookup and clean onboarding state');
assert(recon.includes('const [queueReady,setQueueReady]=useState(false)'),
 'Reconciliation queue must distinguish an unknown list from an empty queue');
assert(recon.includes('queueReady?total??"—":"—"')&&!recon.includes('queueReady?items.length'),
 'Queue header must show the verified full count, never zero on failure or a partial page count');
assert(recon.includes('!queueReady?<div className="empty-state"'),
 'Unavailable reconciliation must never claim that all exceptions were resolved');
assert(recon.includes('if(updating||loading||!queueReady)return'),
 'A failed queue refresh must block decisions against stale records');
assert(recon.includes('A manual decision, not a verified invoice match'),
 'Reconciliation action copy must not falsely assert external evidence');
// Exercise the actual pure response guards with synthetic records.
const Module=require('node:module');
const helper='lib/workspace-directory-contract.ts';
const fixture=new Module(helper,module);fixture.filename=helper;fixture.paths=module.paths;
fixture._compile(ts.transpileModule(read(helper),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,helper);
const {validAccountRows,validAccountCapacity,validClientDirectory}=fixture.exports;
const accountRow={id:'fixture-account',name:'Synthetic salary',account_type:'bank',currency:'INR',institution:null,last4:null,active:true,statementCount:2};
assert(validAccountRows([accountRow])&&validAccountRows([]));
for(const rows of [undefined,null,{},[null],[{...accountRow,statementCount:-1}],[{...accountRow,active:'true'}],[accountRow,accountRow]])assert(!validAccountRows(rows),'malformed account rows must be unavailable');
assert(validAccountCapacity({known:true,limit:3,planCode:'personal_plus'}));
assert(validAccountCapacity({known:false,limit:null,planCode:null}));
for(const value of [undefined,{known:'true',limit:null,planCode:null},{known:true,limit:-1,planCode:null},{known:true,limit:1.5,planCode:null}])assert(!validAccountCapacity(value));
const clientRow={id:'fixture-client',name:'Synthetic client',email:null,status:'active',created_at:'2026-11-01'};
const directory={workspaceId:'fixture-practice-a',canManageClients:true,clients:[clientRow]};
assert(validClientDirectory(directory,'fixture-practice-a'));
assert(validClientDirectory({...directory,canManageClients:false,clients:[]},'fixture-practice-a'));
for(const value of [null,{}, {...directory,workspaceId:'fixture-practice-b'}, {...directory,canManageClients:'false'}, {...directory,clients:[null]}, {...directory,clients:[clientRow,clientRow]}])assert(!validClientDirectory(value,'fixture-practice-a'));
assert(account.includes('validAccountRows(d.accounts)')&&account.includes('validAccountCapacity(d.capacity)'));
assert(read('lib/workspace-directory-contract.ts').includes('export function validClientDirectory'));
assert(read('app/api/ca/clients/route.ts').includes('{clients:[],workspaceId:workspace.id,canManageClients:false}'));
console.log('PASS CA practice/client/reconciliation and Personal budget/account fail-closed status contracts');
