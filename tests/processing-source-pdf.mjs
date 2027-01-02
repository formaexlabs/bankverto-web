import {pendingPageNumbers,carryoverSourcePage} from '../lib/processing/page-slice.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {createStatementVision} from '../lib/processing/workers-ai.mjs';
import * as transactionIntelligence from '../lib/transaction-intelligence.mjs';
import * as semanticEnrichment from '../lib/semantic-enrichment.mjs';
import {createRequire} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import ts from 'typescript';
import sharp from 'sharp';
import {createCanvas} from '@napi-rs/canvas';
import {readStatementImage,readStatementPdf,renderPdfPagesByNumber,renderStructuredStatementCrop} from '../lib/processing/source-rendering.ts';
import {extractPdfPagesWithUnpdf} from '../lib/processing/pdf-tier1-extract.ts';

function fixturePdf() {
  const contents = '0 g 10 10 50 60 re f\nBT /F1 8 Tf 10 180 Td (Debit 25.00) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let source = '%PDF-1.4\n';
  const index = objects.map((object, i) => {
    const offset = source.length;
    source += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  return new Uint8Array(Buffer.from(source + `xref\n0 6\n0000000000 65535 f \n${index.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${source.length}\n%%EOF\n`));
}

function fixturePdfWithImage(width, height) {
  const image = createCanvas(Math.min(width, 100), Math.min(height, 100)).toBuffer('image/jpeg');
  const contents = 'q 100 0 0 100 0 0 cm /Im1 Do Q\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 200] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}endstream`,
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n${image.toString('latin1')}\nendstream`,
  ];
  let source = '%PDF-1.4\n';
  const index = objects.map((object, i) => {
    const offset = Buffer.byteLength(source, 'latin1');
    source += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const xrefOffset = Buffer.byteLength(source, 'latin1');
  source += `xref\n0 6\n0000000000 65535 f \n${index.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(source, 'latin1');
}
test('renders checksum-bound PNG and JPEG inputs for vision and rejects MIME mismatch', async () => {
  const canvas=createCanvas(120,80);
  for(const [mime,bytes] of [
    ['image/png',canvas.toBuffer('image/png')],['image/jpeg',canvas.toBuffer('image/jpeg')],
  ]){
    const manifest={byteSize:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
    const page=await readStatementImage(bytes,manifest,mime);
    assert.equal(page.pageNumber,1);
    assert.equal(page.pageCount,1);
    assert.equal(page.jpeg.readUInt16BE(),0xffd8);
    assert.equal((await sharp(page.jpeg).metadata()).width,120);
    await assert.rejects(readStatementImage(bytes,manifest,mime==='image/png'?'image/jpeg':'image/png'),{message:'invalid_image_source'});
    await assert.rejects(readStatementImage(bytes,{...manifest,sha256:'0'.repeat(64)},mime),{message:'source_checksum_mismatch'});
  }
});

test('preserves detail in large image uploads up to a 2500 pixel longest edge', async () => {
  const bytes = createCanvas(3000,1500).toBuffer('image/png');
  const manifest = {byteSize:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const {jpeg} = await readStatementImage(bytes,manifest,'image/png');
  const {width,height} = await sharp(jpeg).metadata();
  assert.deepEqual({width,height},{width:2500,height:1250});
});

test('renders persisted PDF coordinates and rejects incompatible coordinate systems', async () => {
  const bytes=Buffer.from(fixturePdf());
  const manifest={byteSize:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const box={coordinate_system:'pdf_points_bottom_left',x0:10,y0:10,x1:60,y1:70};
  const png=await renderStructuredStatementCrop(bytes,manifest,1,box);
  assert.equal(png.readUInt32BE(0),0x89504e47);
  assert.equal(await renderStructuredStatementCrop(bytes,manifest,2,box),null);
  assert.equal(await renderStructuredStatementCrop(bytes,manifest,1,{...box,coordinate_system:'image_pixels'}),null);
});

test('checks stored source bytes before rendering and returns numbered JPEG pages', async () => {
  const bytes = Buffer.from(fixturePdf());
  const manifest = {byteSize: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')};
  await assert.rejects(readStatementPdf(bytes, {...manifest, byteSize: bytes.length + 1}, 1).next(),
    {message: 'source_checksum_mismatch'});
  await assert.rejects(readStatementPdf(bytes, {...manifest, sha256: '0'.repeat(64)}, 1).next(),
    {message: 'source_checksum_mismatch'});
  const pages = [];
  for await (const page of readStatementPdf(bytes, manifest, 1)) pages.push(page);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].pageCount, 1);
  assert.equal(pages[0].pageNumber, 1);
  assert.equal(pages[0].jpeg.readUInt16BE(), 0xffd8);
  assert.equal(pages[0].text,'Debit 25.00');
  assert.equal((await sharp(pages[0].jpeg).metadata()).height,2500);

});

test('renders embedded PDF images below the pixel safety limit', async () => {
  const bytes = fixturePdfWithImage(100, 100);
  const manifest = {byteSize:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const pages = [];
  for await (const page of readStatementPdf(bytes, manifest, 1)) pages.push(page);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].jpeg.readUInt16BE(), 0xffd8);
});

test('fails visibly when PDF.js omits an oversized embedded statement image', async () => {
  const bytes = fixturePdfWithImage(6000, 5000);
  const manifest = {byteSize:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  await assert.rejects(async () => {
    for await (const page of readStatementPdf(bytes, manifest, 1)) {
      assert.fail('an omitted embedded image must not be returned as a valid page');
    }
  }, {message:'statement_pdf_image_unreadable'});
});

test('sends the rendered page to vision and stops after a provider error', async context => {
  const bytes = Buffer.from(fixturePdf());
  const manifest = {byteSize: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')};
  const fetch = context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url),'https://api.cloudflare.com/client/v4/accounts/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/ai/run/@cf/google/gemma-4-26b-a4b-it');
    const body = JSON.parse(options.body);
    const image = body.messages[0].content[1].image_url.url;
    assert.equal(Buffer.from(image.split(',')[1], 'base64').readUInt16BE(), 0xffd8);
    return new Response(null, {status: 429, headers:{'retry-after':'60'}});
  });
  const provider = createStatementVision({BANKVERTO_ZERO_ROW_SHADOW_MODEL:'off',BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),BANKVERTO_VISION_CLOUDFLARE_API_TOKEN:'test-vision'});
  await assert.rejects(async () => {
    for await (const page of readStatementPdf(bytes, manifest, 1)) {
      await provider.extractPage(page.jpeg);
    }
  }, {message: 'provider_rate_limited'});
  assert.equal(fetch.mock.callCount(), 1);
});

test('the queue verifies the lease and stored source before paid OCR and stops after a paid failure', async context => {
  const [{default:Module}, {readFileSync}, {default:ts}, provider] = await Promise.all([
    import('node:module'), import('node:fs'), import('typescript'), import('../lib/processing/workers-ai.mjs'),
  ]);
  const checkpointModule=await import('../lib/processing/page-checkpoint.mjs');
  const completenessModule=await import('../lib/processing/page-checkpoint-coverage.mjs');
  const previousKey=process.env.BANKVERTO_PROCESSING_INPUT_KEY;
  process.env.BANKVERTO_PROCESSING_INPUT_KEY='11'.repeat(32);
  context.after(()=>{if(previousKey===undefined)delete process.env.BANKVERTO_PROCESSING_INPUT_KEY;else process.env.BANKVERTO_PROCESSING_INPUT_KEY=previousKey;});
  const previousFinalizer=process.env.BANKVERTO_CHECKPOINT_FINALIZER;
  process.env.BANKVERTO_CHECKPOINT_FINALIZER='0';
  context.after(()=>{if(previousFinalizer===undefined)delete process.env.BANKVERTO_CHECKPOINT_FINALIZER;else process.env.BANKVERTO_CHECKPOINT_FINALIZER=previousFinalizer;});
  let finalizerReady=true;
  let chunks=[], continuationUnits=0, continuations=0;
  let writeMode='ok', writeFailed=false;
let maxWindowRows=0, fullMetadataReads=0;
let pageCostMs=115000, longPages=0, failPage=0, failuresLeft=0, paidPages=[], clock=Date.now();
  const now=Date.now.bind(Date);
  context.mock.method(Date,'now',()=>longPages?clock:now());
  const bytes = Buffer.from(fixturePdf());
  const hash = createHash('sha256').update(bytes).digest('hex');
  const calls = [];
  let stage = 5, ocrFails = false, dispatchAuthorized = true, providerCalls = 0;
  let routingMime='application/pdf';const relays=[];
  let consent = true, downloads = 0, emptyReads = 0, balanceConflict = false, summaryMode=null, summaryCalls=0;
  const renderHeights = [];
  const service = {
    rpc:async (name, args)=>{
      calls.push(name);
      if (name === 'validate_processing_dispatch') return {data:dispatchAuthorized};
      if (name === 'claim_processing_job' || name === 'claim_processing_job_gated') return {data:{id:args.p_job_id,document_id:'document',workspace_id:'workspace',
        worker_id:args.p_worker_id,status:'processing',progress:stage,attempts:1,continuation_units:continuationUnits,continuations}};
      if (name === 'cloudflare_statement_finalizer_ready') return {data:finalizerReady};
      if (name === 'claim_statement_category_candidates') return {data:null};
      if(name==='yield_processing_job'){
        const units=chunks.filter(c=>c.status==='completed').length;
        continuationUnits=units;continuations++;
        return {data:null};
      }
      if (name === 'prepare_processing_chunks') {
        chunks=Array.from({length:args.p_page_count},(_,i)=>({id:'chunk-'+i,chunk_index:i,page_start:i+1,page_end:i+1,status:'queued',attempts:0,checkpoint:null}));
        return {data:null};
      }
      if (name === 'update_processing_job') {
        if (writeMode==='lease_lost' && args.p_chunk_id) return {data:false};
        if (writeMode==='schema' && args.p_chunk_id) return {data:null,error:{code:'42883',message:'function does not exist'}};
        if (writeMode==='transient_once' && args.p_chunk_patch?.status==='completed' && !writeFailed) { writeFailed=true; return {data:null,error:{code:'network',message:'fetch failed'}}; }
        if (writeMode==='always_down' && args.p_chunk_id) return {data:null,error:{code:'network',message:'fetch failed'}};
        stage = args.p_patch.progress;
        if(args.p_chunk_id){const chunk=chunks.find(c=>c.id===args.p_chunk_id);assert.ok(chunk);Object.assign(chunk,args.p_chunk_patch);}
        calls.push(args.p_patch.status);
        return {data:true};
      }
      if(name==='refund_document_payg_pages'){
        assert.deepEqual(args,{p_document_id:'document'});
        return {data:0,error:null};
      }
      assert.equal(name,'finalize_cloudflare_statement_checkpoints');
      assert.ok(args.p_worker_id.startsWith('cloudflare-vision:'));
      assert.equal(args.p_source_sha256,hash);
      assert.equal(args.p_rows[0].amount,'10.25');
      assert.equal(args.p_rows[0].pageRow,1);
      if(!longPages)assert.equal(args.p_rows[0].label,null,'optional AI description cues no longer run before the ledger is written');
      if(summaryMode==='success'){
        assert.equal(args.p_financial.opening_balance,'0.0000');
        assert.equal(args.p_financial.closing_balance,'500.1234');
        assert.equal(args.p_financial.opening_balance_source,'statement_summary_model');
        assert.equal(args.p_financial.statement_order,'desc');
        assert.equal(args.p_financial.net_change_check,'unavailable');
      }else if(balanceConflict){
        assert.equal(args.p_financial.net_change_check,'unavailable');
        assert.equal(args.p_financial.opening_balance_check,'unverifiable');
        assert.equal(args.p_financial.closing_balance_check,'unverifiable');
        assert.equal(args.p_financial.verification,'model_extracted');
        assert.equal(args.p_financial.opening_balance,'100.00');
        assert.equal(args.p_financial.closing_balance,'500.00');
        assert.equal(args.p_rows[0].amount,'10.25');
      }else{
        assert.deepEqual(args.p_financial,{currency:'INR',source_unit:'page',verification:'model_extracted',model:'qwen/qwen3.8-27b',opening_balance:null,closing_balance:null,opening_balance_source:null,closing_balance_source:null,opening_balance_check:'unavailable',closing_balance_check:'unavailable',net_change_check:'unavailable'});
      }
      assert.equal(args.p_rows[0].balance,null);
      assert.ok(chunks.every(c=>c.status==='completed'&&c.checkpoint));
      const expectedFirst=longPages||1; // every ledger row in one atomic call
      assert.equal(args.p_rows.length,expectedFirst);
      assert.deepEqual(args.p_rows.map(r=>r.page),Array.from({length:expectedFirst},(_,i)=>i+1));
      chunks=[]; // the production completion trigger removes checkpoints
      continuationUnits=0;continuations=0;
      return {data:args.p_rows.length};
    },
    from:table=>{
      if(table==='processing_chunks'){
        let cols='',id=null,head=false,notStatus=null,status=null,pageStart=null,cap=Infinity;
        const view=()=>chunks.filter(c=>(!status||c.status===status)&&(!notStatus||c.status!==notStatus)&&(pageStart===null||c.page_start===pageStart));
        const q={select:(c,opts)=>{cols=c;head=Boolean(opts?.head);return q;},
          eq:(col,v)=>{if(col==='id')id=v;if(col==='status')status=v;if(col==='page_start')pageStart=v;return q;},
          neq:(col,v)=>{if(col==='status')notStatus=v;return q;},limit:n=>{cap=n;return q;},order:()=>q,
          range:async(from,to)=>{if(!cols.includes('checkpoint'))fullMetadataReads++;return {data:structuredClone(chunks.slice(from,to+1)).map(c=>{if(!cols.includes('checkpoint'))delete c.checkpoint;return c;})};},
          maybeSingle:async()=>pageStart!==null
            ?{data:structuredClone(view()[0]??null)}
            :{data:{checkpoint:structuredClone(chunks.find(c=>c.id===id)?.checkpoint??null)}},
          then:(resolve,reject)=>{
            let out;
            if(head)out={count:view().length,error:null};
            else{
              if(cap!==Infinity)maxWindowRows=Math.max(maxWindowRows,Math.min(cap,view().length));
              out={data:structuredClone(view().slice(0,cap)).map(c=>{if(!cols.includes('checkpoint'))delete c.checkpoint;return c;}),error:null};
            }
            return Promise.resolve(out).then(resolve,reject);}};
        return q;}
      if(table==='processing_jobs'){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{document_id:'document',workspace_id:'workspace',status:'processing'}})};return q;}
      assert.equal(table,'documents');
      const q = {select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{
        storage_path:'workspace/document.pdf',source_sha256:hash,byte_size:bytes.length,mime_type:routingMime,uploaded_by:'fixture-uploader',
      }})};
      return q;
    },
    storage:{from:()=>({download:async()=>{downloads++;return {data:new Blob([bytes])};}})},
  };
  const loadLocalTs = (tsPath, localMocks = {}) => {
    const abs = resolve(tsPath);
    const localMod = new Module(abs);
    localMod.filename = abs;
    localMod.require = (dep) => {
      if (Object.hasOwn(localMocks, dep)) return localMocks[dep];
      if (dep === 'server-only') return {};
      if (dep.endsWith('transaction-intelligence.mjs')) return transactionIntelligence;
      if (dep.endsWith('semantic-enrichment.mjs')) return semanticEnrichment;
      if (dep.startsWith('.')) {
        const target = resolve(dirname(abs), dep);
        const withTs = existsSync(target) ? target : `${target}.ts`;
        if (existsSync(withTs) && !withTs.endsWith('.mjs')) return loadLocalTs(withTs, localMocks);
      }
      return mod.require(dep);
    };
    localMod._compile(ts.transpileModule(readFileSync(abs, 'utf8'), {
      compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
    }).outputText, abs);
    return localMod.exports;
  };
  const mod = new Module('cloudflare-processing-job');
  mod.require = name => {
    if (name === 'server-only') return {};
    if (name === 'node:crypto') return {createHash,randomUUID:()=> '11111111-1111-4111-8111-111111111111'};
    if (name === '../supabase/service-admin') return {createServiceAdmin:()=>service};
    if (name === './page-slice.mjs') return {pendingPageNumbers,carryoverSourcePage};
    if (name === './config') return {PROCESSING_CONFIG:{gemmaModel:'@cf/google/gemma-4-26b-a4b-it',pagesPerMicroBatch:3,structuredRowsPerBatch:100,semanticPatternsPerBatch:35,dailyNeuronLimitPerAccount:10000,failoverNeuronThreshold:9500,workerCallTimeoutMs:25000,visionCallTimeoutMs:60000,maxTransientRetries:3,maxActiveJobs:2,visionConcurrency:3,visionRetryBaseMs:1500,maxPdfPages:1000}};
    if (name === '../statement-processing-formats') return {isNativeStatementMime:mime=>mime==='text/csv',isVisualStatementMime:mime=>mime==='application/pdf',isGenericTableMime:mime=>mime==='text/csv',isStructuredFinancialMime:()=>false};
    if (name === './page-checkpoint.mjs') return checkpointModule;
    if (name === './page-checkpoint-coverage.mjs') return completenessModule;
    if (name === './source-rendering') return {readStatementImage,readStatementPdf:async function*(...args){
      if(!longPages){yield* readStatementPdf(...args);return;}
      for(let p=1;p<=longPages;p++)yield {pageNumber:p,pageCount:longPages,jpeg:Buffer.alloc(0),text:args[4]?.(p)?'':String(p)};
    }};
    if (name === './semantic-job') return {unifiedSemanticEnabled:()=>false,hasUnifiedSemanticConsent:async()=>false,enqueueUnifiedSemantics:async()=>false,runInlineTier2BatchedEnrichment:async()=>undefined};
    if (name === './payg-refund') return loadLocalTs('lib/processing/payg-refund.ts');
    if (name === '../ca-bank-accounts') return {autoBindDocumentBankAccount:async()=>null};
    if (name === '../cross-account-transfers') return {scanAndFlagWorkspaceCrossAccountTransfers:async()=>null};
    if (name === '../personal-accounts') return {autoLinkPersonalFinancialAccount:async()=>null};
    if (name === './category-resolver') return loadLocalTs('lib/processing/category-resolver.ts');
    if (name === './tier1-classifier') return loadLocalTs('lib/processing/tier1-classifier.ts');
    if (name === './ledger-reconciliation') return loadLocalTs('lib/processing/ledger-reconciliation.ts');
    if (name === './statement-reconciler') return loadLocalTs('lib/processing/statement-reconciler.ts');
    if (name === '../universal-narration-parser') return loadLocalTs('lib/universal-narration-parser.ts');
    if (name === './transaction-schema-guard') return loadLocalTs('lib/processing/transaction-schema-guard.ts');
    if (name === './vision-consent') return {hasStatementVisionConsent:async (_db,document,uploader)=>{
      assert.equal(document,'document');
      assert.equal(uploader,'fixture-uploader');
      return consent;
    }};
    if (name === '../processing-priority') return {statementTopic:(native,priority)=>(native?'bankverto-native-statements':'bankverto-ocr-standalone')+(priority?'-priority':'')};
    if (name === './pdf-tier1-extract') return {isTier1NativePdfEnabled:()=>false,extractPdfPagesWithUnpdf:async()=>null};
    if (name === '@vercel/queue') return {send:async(topic,message,options)=>relays.push({topic,message,options})};
    if (name === '../transaction-intelligence.mjs') return {merchantEvidenceForAi:()=>null};
    if (name === '../upload-allowance') return {MAX_UPLOAD_FILE_BYTES:25*1024*1024};
    if (name === './workers-ai.mjs') return {
      ...provider,createStatementVision:()=>({
        model:'qwen/qwen3.8-27b',timeoutMs:120000,
        resolveStatementSummary:async()=>{summaryCalls++;if(summaryMode==='success')return {currency:'INR',order:'desc',openingBalance:'0.0000',closingBalance:'500.1234'};throw Error('provider_timeout');},
        extractPage:async (jpeg,_signal,text)=>{
          if(longPages){
            const page=Number(text);assert.ok(page>=1&&page<=longPages);
            paidPages.push(page);clock+=pageCostMs;
            if(page===failPage&&failuresLeft-->0)throw Error('provider_rate_limited');
            return {currency:'INR',openingBalance:null,closingBalance:null,coverage:'transactions',rows:[['2026-01-01','Card purchase Private Counterparty UTR:'+(1000000000+page),'-10.25',null]]};
          }
          assert.equal(text,'Debit 25.00');
          assert.equal(stage,30);
          providerCalls++;
          if (ocrFails) throw new Error(ocrFails===true?'provider_access_denied':ocrFails);
          renderHeights.push((await sharp(jpeg).metadata()).height);
          if (emptyReads > 0) {
            emptyReads--;
            return {currency:'USD',openingBalance:null,closingBalance:null,rows:[],coverage:'no_transactions'};
          }
          return {currency:'INR',openingBalance:balanceConflict?'100.00':null,closingBalance:balanceConflict?'500.00':null,coverage:'transactions',rows:[['2026-01-01','Card purchase Private Counterparty 1234500012','-10.25',null]]};
        },
      }),
      createStatementWorkersAi:()=>({
        suggestDescriptionCues:async rows=>{
          assert.ok(rows.length>0&&rows.every(r=>r.direction==='debit'&&r.minimizedNarration==='card purchase'));
          return rows.map((_,index)=>({index,cue:'card_purchase'}));
        },
      }),
    };
    throw Error('Unexpected dependency: '+name);
  };
  const path = 'lib/processing/statement-job.ts';
  mod._compile(ts.transpileModule(readFileSync(path,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText,path);
  const message = {jobId:'job',dispatchToken:'validated-token'};
  const run = mod.exports.runCloudflarePdfJob;
  dispatchAuthorized = false;
  assert.equal(await run(message),'terminal');
  assert.deepEqual(calls,['validate_processing_dispatch']);
  dispatchAuthorized = true;
  consent = false;
  assert.equal(await run(message),'terminal');
  assert.equal(downloads,0,'the worker checks acknowledgment before using source bytes');
  assert.equal(providerCalls,0);
  consent = true;
  assert.equal(await run(message),'completed');
  assert.equal(providerCalls,1);
  assert.deepEqual(renderHeights,[2500]);
  // A transient provider failure is retried, then the page returns to the queue
  // and the job yields instead of failing; nothing is lost and nothing is replayed.
  process.env.BANKVERTO_VISION_RETRY_BASE_MS='1';
  ocrFails = 'provider_rate_limited';stage = 5;
  const beforeTransient=providerCalls;
  assert.equal(await run(message),'continued');
  assert.equal(providerCalls-beforeTransient,3,'a transient page failure is retried a bounded number of times');
  assert.ok(chunks.every(c=>c.status!=='processing'),'an interrupted page returns to the queue');
  assert.equal(calls.filter(c=>c==='refund_document_payg_pages').length,1,'non-terminal transient retry must not refund PAYG pages (only prior consent failure did)');
  // The per-call cap firing while the job still has time is a slow provider, not an
  // exhausted job: it is retried and recorded on the page (this was reported as a deadline
  // and silently requeued with no error, which is how a 38-page statement looped forever).
  ocrFails = 'worker_deadline_exceeded';stage = 5;
  const beforeCap=providerCalls;
  assert.equal(await run(message),'continued');
  assert.equal(providerCalls-beforeCap,3,'a per-call timeout is retried a bounded number of times');
  assert.ok(chunks.some(c=>c.error_code==='provider_timeout'),'the timeout is recorded on the page');
  // A hard provider rejection still fails the job for review.
  const refundsBeforeHardFail=calls.filter(c=>c==='refund_document_payg_pages').length;
  ocrFails = true;stage = 5;
  assert.equal(await run(message),'terminal');
  assert.equal(calls.filter(c=>c==='refund_document_payg_pages').length,refundsBeforeHardFail+1,'terminal failure refunds PAYG pages once');
  // A page claimed by the failed run stays protected for the 30 s claim window; the retry arrives after it.
  chunks.forEach(c=>{if(c.status==='processing')c.started_at=new Date(Date.now()-60_000).toISOString();});

  ocrFails = false;stage = 5;emptyReads = 1;
  const finalizations = () => calls.filter(call=>call==='finalize_cloudflare_statement_checkpoints').length;
  const completedBeforeEmpty = finalizations();
  const downloadsBeforeEmpty = downloads;
  assert.equal(await run(message),'terminal');
  assert.equal(providerCalls,9,'an empty high-detail read makes exactly one more provider call');
  assert.deepEqual(renderHeights,[2500,2500]);
  assert.equal(finalizations(),completedBeforeEmpty);
  assert.equal(downloads,downloadsBeforeEmpty + 1);

  // A missing database migration must fail before invoking the model.
  finalizerReady=false;
  chunks=[];stage=5;continuationUnits=0;continuations=0;
  const beforeGate=providerCalls;
  assert.equal(await run(message),'terminal');
  assert.equal(providerCalls,beforeGate);
  assert.ok(calls.includes('cloudflare_statement_finalizer_ready'));
  finalizerReady=true;
  stage=5;
  assert.equal(await run(message),'completed');
  assert.equal(providerCalls,beforeGate+1);
  assert.ok(calls.includes('finalize_cloudflare_statement_checkpoints'));

  // A saved extraction with contradictory balance labels must still finalize
  // on the upgraded path, without altering amounts or repeating model inference.
  balanceConflict=true;stage=5;chunks=[];
  const beforeConflict=providerCalls;
  assert.equal(await run(message),'completed');
  assert.equal(providerCalls,beforeConflict+1);
  // Existing encrypted results from the old reconciliation blocker can finish
  // on an explicit retry without another paid read or changing a single row.
  stage=5;continuationUnits=0;continuations=0;
  chunks=[{id:'chunk-0',chunk_index:0,page_start:1,page_end:1,status:'completed',attempts:1,
    checkpoint:checkpointModule.sealPageCheckpoint({workspaceId:'workspace',documentId:'document',jobId:'job',sha256:hash,model:'qwen/qwen3.8-27b',page:1,pageCount:1},{
      currency:'INR',openingBalance:'100.00',closingBalance:'500.00',coverage:'transactions',
      rows:[['2026-01-01','Card purchase Private Counterparty 1234500012','-10.25',null]]
    })}];
  const beforeSaved=providerCalls;
  assert.equal(await run(message),'completed');
  assert.equal(providerCalls,beforeSaved,'old financial rejection must not require paid re-extraction');
  balanceConflict=false;
  summaryMode='success';stage=5;chunks=[];const beforeSummary=summaryCalls;
  assert.equal(await run(message),'completed');assert.equal(summaryCalls,beforeSummary+1);
  summaryMode='failure';stage=5;chunks=[];
  assert.equal(await run(message),'completed');assert.equal(summaryCalls,beforeSummary+2);
  summaryMode=null;
  // Checkpoint-write trouble never fails a paid job.
  process.env.BANKVERTO_VISION_RETRY_BASE_MS='1';
  writeMode='lease_lost';stage=5;chunks=[];
  assert.equal(await run(message),'deferred','a lost lease leaves the job to its new owner');
  writeMode='schema';stage=5;chunks=[];
  assert.equal(await run(message),'terminal','a schema/permission error is reported as such, not retried');
  writeMode='always_down';stage=5;chunks=[];
  assert.equal(await run(message),'continued','a database outage re-queues the job instead of failing it');
  writeMode='transient_once';writeFailed=false;stage=5;chunks=[];
  assert.notEqual(await run(message),'terminal','one transient write failure is retried');
  writeMode='ok';chunks=[];
  for(const count of [50,200]){
    // A statement of hundreds of pages with one page that is rate limited for
    // several attempts must still complete without a manual retry or replaying a paid page.
    longPages=count;failPage=38;failuresLeft=5;paidPages=[];chunks=[];stage=5;continuationUnits=0;continuations=0;
    let status;
    for(let invocation=0;invocation<count*2;invocation++){
      status=await run(message);if(status!=='continued')break;
    }
    assert.equal(status,'completed','count '+count);
    assert.equal(chunks.length,0,'finalization consumed every saved page checkpoint');
    assert.deepEqual([...new Set(paidPages)].sort((a,b)=>a-b),Array.from({length:count},(_,i)=>i+1));
    assert.equal(paidPages.length,count+5,'only the failed attempts are paid twice');
  }

  // A 1,000-page statement with realistic latency. Pages of one batch overlap in
  // real life, so each of the 3 concurrent calls costs a third of the 40 s page
  // latency on the simulated clock. Every invocation must stay inside the job
  // deadline, and the whole run must need far fewer than 100 deliveries (the
  // queue's per-message limit), which continuation-by-new-message no longer uses anyway.
  pageCostMs=40000/3;longPages=1000;failPage=0;failuresLeft=0;paidPages=[];chunks=[];stage=5;continuationUnits=0;continuations=0;
  let deliveries=0,longest=0,done=false;
  for(;deliveries<200;deliveries++){
    const began=clock;
    const status=await run(message);
    longest=Math.max(longest,clock-began);
    if(status==='completed'){done=true;deliveries++;break;}
    if(status!=='continued')throw Error('unexpected status '+status);
  }
  assert.ok(done,'the 1,000-page statement completes');
  assert.ok(maxWindowRows<=12,'a delivery reads at most 12 pending page rows, never all 1,000: '+maxWindowRows);
  assert.ok(fullMetadataReads<=deliveries+3,'only the single finalization pass pages through every row');
  assert.equal(chunks.length,0,'finalization consumed every saved page checkpoint');
  console.log('scale_1000_pages deliveries='+deliveries+' longest_invocation_ms='+longest+' pages_paid='+paidPages.length);
  assert.ok(longest<=190000,'no invocation runs past its batch cutoff plus one page: '+longest);
  assert.ok(deliveries<100,'1,000 pages fit in fewer than 100 deliveries: '+deliveries);
  assert.equal(paidPages.length,1000,'every page is read exactly once');
  pageCostMs=115000;longPages=0;
});

test('unpooled ArrayBuffer stays undetached across Tier 1 unpdf and Tier 2 PDF.js entry points', async () => {
  const source = fixturePdf();
  const ab = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const bytes = Buffer.from(ab);
  assert.equal(bytes.byteOffset, 0);
  assert.equal(bytes.byteLength, bytes.buffer.byteLength);
  const originalLength = bytes.byteLength;
  const manifest = {byteSize: originalLength, sha256: createHash('sha256').update(bytes).digest('hex')};

  const tier1 = await extractPdfPagesWithUnpdf({bytes, maxPages: 1});
  assert.ok(tier1 && tier1.pageCount === 1);
  assert.equal(bytes.buffer.detached, false, 'extractPdfPagesWithUnpdf must not detach source ArrayBuffer');
  assert.equal(bytes.byteLength, originalLength);

  const pages = [];
  for await (const page of readStatementPdf(bytes, manifest, 1)) pages.push(page);
  assert.equal(pages.length, 1);
  assert.equal(bytes.buffer.detached, false, 'readStatementPdf must not detach source ArrayBuffer');
  assert.equal(bytes.byteLength, originalLength);

  const crop = await renderStructuredStatementCrop(bytes, manifest, 1, {
    coordinate_system: 'pdf_points_bottom_left', x0: 10, y0: 10, x1: 60, y1: 70,
  });
  assert.ok(crop && crop.readUInt32BE(0) === 0x89504e47);
  assert.equal(bytes.buffer.detached, false, 'renderStructuredStatementCrop must not detach source ArrayBuffer');
  assert.equal(bytes.byteLength, originalLength);

  const rendered = await renderPdfPagesByNumber(bytes, manifest, [1]);
  assert.equal(rendered.size, 1);
  assert.equal(bytes.buffer.detached, false, 'renderPdfPagesByNumber must not detach source ArrayBuffer');
  assert.equal(bytes.byteLength, originalLength);
});
