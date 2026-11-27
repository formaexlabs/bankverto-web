// Whole anonymous path with real SQL authorization, actual PDF rendering and
// Workers AI request/response code. Only Turnstile, AI wire responses and
// Supabase's HTTP transport are replaced; no live provider or financial file.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {readStatementPdf,readStatementImage} from '../lib/processing/source-rendering.ts';
import {createStatementVision} from '../lib/processing/workers-ai.mjs';
const require=createRequire(import.meta.url),Module=require('node:module'),ts=require('typescript');
function load(file,mocks={}){
 const p=resolve(file),m=new Module(p);m.filename=p;m.paths=require.resolve.paths('next');m.require=n=>n in mocks?mocks[n]:require(n);
 m._compile(ts.transpileModule(readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);return m.exports;
}
const contract=load('lib/anonymous-preview-contract.ts'),notice=contract.ANONYMOUS_PREVIEW_NOTICE;
const helper=load('lib/anonymous-preview.ts',{'server-only':{},'./anonymous-preview-contract':contract});
const environment={BANKVERTO_ANONYMOUS_PREVIEW_ENABLED:'1',BANKVERTO_PREVIEW_SCOPE_CONFIRMED:notice,BANKVERTO_AI_PROCESSING_PERMISSION_CONFIRMED:'true',BANKVERTO_SECURITY_OPERATIONS_CONFIRMED:'true',BANKVERTO_PREVIEW_CAPACITY_CONFIRMED:'true',VERCEL:'1',VERCEL_ENV:'production',BANKVERTO_PREVIEW_HOST:'bankverto.com',BANKVERTO_PREVIEW_TURNSTILE_SITE_KEY:'synthetic-sitekey',BANKVERTO_PREVIEW_TURNSTILE_SECRET:'synthetic-secret-not-real',BANKVERTO_PREVIEW_HMAC_KEY:'a'.repeat(64),BANKVERTO_PREVIEW_VISION_ACCOUNT_ID:'b'.repeat(32),BANKVERTO_PREVIEW_VISION_TOKEN:'synthetic-token-not-real',NEXT_PUBLIC_SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic-not-real'};
const cfg=helper.anonymousPreviewConfig(environment);assert(cfg);
const db=new PGlite();
const originalFetch=globalThis.fetch;
function pdf(n){
 const font=3+n*2;
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Kids [${Array.from({length:n},(_,i)=>(3+i*2)+' 0 R').join(' ')}] /Count ${n} >>`];
 for(let i=0;i<n;i++){
  const text=`BT /F1 8 Tf 10 180 Td (Fictional transaction page ${i+1}) Tj ET\n`;
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${4+i*2} 0 R >>`,`<< /Length ${text.length} >>\nstream\n${text}endstream`);
 }
 objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 let data='%PDF-1.4\n';
 const index=objects.map((o,i)=>{const offset=data.length;data+=`${i+1} 0 obj\n${o}\nendobj\n`;return String(offset).padStart(10,'0')+' 00000 n \n'});
 return Buffer.from(data+`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${index.join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${data.length}\n%%EOF\n`);
}
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema cron;
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;`);
 await db.exec(readFileSync('database/supabase/migrations/20261127165659_anonymous_conversion_reservations.sql','utf8'));
 await db.exec('set role service_role');
 const service={rpc:async(name,args)=>{
  assert(['reserve_anonymous_conversion','consume_anonymous_conversion'].includes(name));
  const keys=name==='reserve_anonymous_conversion'?['p_ticket','p_visitor','p_challenge','p_notice']:['p_ticket','p_visitor','p_notice'];
  const {rows}=await db.query('select public.'+name+'('+keys.map((_,i)=>'$'+(i+1)).join(',')+') ok',keys.map(k=>args[k]));
  return {data:rows[0].ok,error:null};
 }};
 const imports={'@/lib/anonymous-preview':{...helper,anonymousPreviewConfig:()=>cfg},'@/lib/anonymous-preview-contract':contract,'@/lib/supabase/service-admin':{createServiceAdmin:()=>service},'@/lib/processing/source-rendering':{readStatementPdf,readStatementImage},'@/lib/processing/workers-ai.mjs':{createStatementVision}};
 const verify=load('app/api/anonymous-preview/verify/route.ts',imports).POST;
 const convert=load('app/(trial)/try-converter/upload/convert/route.ts',imports).POST;
 let calls=0,challengeCalls=0;
 globalThis.fetch=async(url,options)=>{
  if(url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'){challengeCalls++;return Response.json({success:true,hostname:'bankverto.com',action:'statement_preview'});}
  assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+cfg.account+'/ai/run/@cf/google/gemma-4-26b-a4b-it');
  const body=JSON.parse(options.body);assert.equal(body.store,false);assert.equal(options.headers.Authorization,'Bearer '+cfg.token);
  const pieces=body.messages[0].content;const img=Buffer.from(pieces.find(x=>x.type==='image_url').image_url.url.split(',')[1],'base64');
  assert.equal(img.readUInt16BE(),0xffd8);
  assert(pieces.some(x=>x.type==='text'&&x.text.includes('Fictional transaction page '+(calls+1))));
  calls++;return Response.json({success:true,result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({currency:'INR',rows:[{date:'2026-11-01',narration:'Fictional transaction',amount:'-12.50',balance:null},{date:null,narration:'Unreadable source',amount:null,balance:'999.00'}]})}}]}});
 };
 const base='https://bankverto.com',h={'origin':base,'sec-fetch-site':'same-origin','x-vercel-forwarded-for':'192.0.2.1'};
 async function ticket(ip,challenge){
  const body=new URLSearchParams({adult:'yes',authority:'yes',consent:notice,'cf-turnstile-response':challenge}).toString();
  const res=await verify(new Request(base+'/api/anonymous-preview/verify',{method:'POST',body,headers:{...h,'x-vercel-forwarded-for':ip,'content-type':'application/x-www-form-urlencoded','content-length':Buffer.byteLength(body)}}));
  assert.equal(res.headers.get('location'),base+'/try-converter/upload');
  return res.cookies.get(helper.PREVIEW_COOKIE).value;
 }
 function upload(ticket,bytes,ip='192.0.2.1'){
  const req=new Request(base+'/try-converter/upload/convert',{method:'POST',body:bytes,headers:{...h,'x-vercel-forwarded-for':ip,'content-type':'application/pdf','content-length':bytes.length,'x-preview-notice':notice}});
  req.cookies={get:()=>({value:ticket})};return req;
 }
 const first=await ticket('192.0.2.1','test-1'),bytes=pdf(5);
 const response=await convert(upload(first,bytes));
 assert.equal(response.status,200);const out=await response.json();assert.equal(out.pages,5);assert.equal(out.rows.length,10);assert.equal(out.rows[1].amount,null);assert.equal(out.rows[1].balance,'999.00');assert.equal(out.rows[8].page,5);assert.equal(calls,5);
 assert.equal((await convert(upload(first,bytes))).status,429);assert.equal(calls,5);
 const second=await ticket('192.0.2.2','test-2');assert.equal((await convert(upload(second,pdf(6),'192.0.2.2'))).status,400);assert.equal(calls,5);assert.equal(challengeCalls,2);
 const {rows}=await db.query('select ticket_digest,visitor_digest,challenge_digest,notice_version,consumed_at from public.anonymous_conversion_reservations');
 assert.equal(rows.length,2);for(const row of rows){assert(row.consumed_at);assert.match(row.ticket_digest,/^[a-f0-9]{64}$/);assert(!JSON.stringify(row).includes('Fictional transaction'));}
 console.log('PASS end-to-end synthetic anonymous trial: real reservation migration, challenge wire validation, 5 rendered PDF pages, real AI protocol decoding with unresolved fields, replay and 6-page rejection, no persistence of financial records');
}finally{globalThis.fetch=originalFetch;await db.close()}
