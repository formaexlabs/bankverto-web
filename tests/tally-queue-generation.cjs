const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const path=require('node:path');
const ts=require('typescript');
const {unzipSync,strFromU8}=require('fflate');
const {spawnSync}=require('node:child_process');
const loaded=new Map();
function local(file,mocks={}){
 const filename=path.resolve(file);
 if(loaded.has(filename)&&!Object.keys(mocks).length)return loaded.get(filename);
 const mod=new Module(filename,module);mod.filename=filename;mod.paths=module.paths;
 const resolver=mod.require.bind(mod);
 mod.require=name=>name in mocks?mocks[name]:name.startsWith('./')||name.startsWith('../')?(name.endsWith('.mjs')?resolver(path.resolve(path.dirname(filename),name)):local(path.resolve(path.dirname(filename),name.endsWith('.ts')?name:name+'.ts'))):resolver(name);
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
 if(!Object.keys(mocks).length)loaded.set(filename,mod.exports);
 return mod.exports;
}
const options={company:'Synthetic Co',bankLedger:'Bank',suspenseLedger:'Suspense A/c',allowUnreviewed:false,ledgers:[{name:'Bank',group:'Bank Accounts'},{name:'Party',group:'Sundry Debtors'},{name:'Cash',group:'Cash-in-Hand'}]};
const row={id:'synthetic-row',transaction_date:'2026-11-20',amount:'10.001',direction:'credit',currency:'INR',review_required:false,category_review_required:false,merchant_name_incomplete:false,
 bill_allocations:[{invoiceNumber:'INV-A',ledger:'Party',amount:'5.0001'},{invoiceNumber:'INV-B',ledger:'Party',amount:'5.0009'}]};
let job={id:'export-fixture',workspace_id:'workspace-fixture',format:'tally_xml',row_count:1},current=row,output,operations=[],terminal=false,markedIds=[];
const callback=local('app/api/queues/export/route.ts',{
 '@vercel/queue':{handleCallback:handler=>handler},
 '@supabase/supabase-js':{createClient:()=>({storage:{from:bucket=>({uploadToSignedUrl:async(p,t,bytes,meta)=>{assert.equal(bucket,'bankverto-exports');output={bytes,meta};return {}}})}})},
 '@/lib/exports/worker':{exportWorkerOperation:async(_id,_worker,op)=>{operations.push(op);if(op==='claim')return terminal?{status:'completed'}:{status:'claimed',job,storagePath:'test/path',uploadToken:'synthetic-token'};if(op==='read')return {rows:[{ordinal:1,payload:{row:current,options}}]};return {terminal:true};},markTransactionsExported:async(_db,_ws,ids)=>{markedIds=ids;}},
 '@/lib/supabase/service-admin':{createServiceAdmin:()=>({})},
 '@/lib/exports/rows':local('lib/exports/rows.ts'),
 '@/lib/exports/workbook':local('lib/exports/workbook.ts'),
 '@/lib/exports/serialize':local('lib/exports/serialize.ts'),
 '@/lib/accounting':local('lib/accounting.ts'),
 '@/lib/exports/tally-xlsx':local('lib/exports/tally-xlsx.ts'),
}).POST;
(async()=>{
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='synthetic-key';
 await callback({exportId:job.id});assert.deepEqual(operations,['claim','read','complete']);
 assert.equal(output.meta.contentType,'application/xml; charset=utf-8');
 const xmlCheck=spawnSync('python3',['-c',`
import sys
from decimal import Decimal
from xml.etree import ElementTree as ET
root=ET.fromstring(sys.stdin.buffer.read())
v=root.find('.//VOUCHER')
assert v is not None
bills=v.findall('.//BILLALLOCATIONS.LIST')
assert [(b.findtext('NAME'),b.findtext('BILLTYPE'),b.findtext('AMOUNT')) for b in bills]==[
 ('INV-A','Agst Ref','5.0001'),
 ('INV-B','Agst Ref','5.0009'),
]
legs=v.findall('ALLLEDGERENTRIES.LIST')
assert sum((Decimal(lg.findtext('AMOUNT')) for lg in legs),Decimal(0))==0
`],{input:output.bytes,encoding:'utf8'});
 assert.equal(xmlCheck.status,0,xmlCheck.stderr||xmlCheck.stdout);
 assert.deepEqual(markedIds,['synthetic-row']);
 // Contra pair must mark paired_transaction_id exported too
 current={...row,id:'contra-dr-1',bill_allocations:undefined,ledger_account:'Cash',voucher_type_override:'Contra',paired_transaction_id:'contra-cr-2'};
 operations=[];markedIds=[];
 await callback({exportId:job.id});assert.deepEqual(operations,['claim','read','complete']);
 assert.deepEqual(new Set(markedIds),new Set(['contra-dr-1','contra-cr-2']));
 current=row;
 job={...job,format:'tally_xlsx'};operations=[];
 await callback({exportId:job.id});assert.deepEqual(operations,['claim','read','complete']);
 const files=unzipSync(new Uint8Array(output.bytes));
 const xml=Object.entries(files).filter(([name])=>name.endsWith('.xml')).map(([,bytes])=>strFromU8(bytes)).join('');
 assert.match(xml,/INV-A/);assert.match(xml,/INV-B/);assert.match(xml,/Bill Reference/);
 current={...row,bill_allocations:[{invoiceNumber:'INV-C',ledger:'Not in CoA',amount:'10.001'}]};operations=[];output=undefined;
 await callback({exportId:job.id});assert.deepEqual(operations,['claim','read','reject']);assert.equal(output,undefined);
 terminal=true;operations=[];await callback({exportId:job.id});assert.deepEqual(operations,['claim']);
 console.log('PASS Tally queue generates XML and XLSX from immutable synthetic snapshots, rejects invalid ledgers, and handles redelivery');
})().catch(error=>{console.error(error);process.exitCode=1});
