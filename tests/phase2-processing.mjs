import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isLeaseExpired,manualRecoveryAvailable,savedPagesLabel,ageLabel,workerStateLabel,pageCounts} from '../lib/processing-telemetry.ts';
import {pendingPageNumbers,carryoverSourcePage,isFreshlyClaimed} from '../lib/processing/page-slice.mjs';
import {deriveUploadDocumentId,classifyUploadState} from '../lib/upload-idempotency.ts';
import {createHash,randomBytes} from 'node:crypto';
import {Sha256,sha256HexOfBlob} from '../lib/sha256-stream.ts';
import {detectPdfEncryption,scanPdfPageCount,inspectPdfMetadata} from '../lib/pdf-bounded-scan.ts';

const read=file=>readFileSync(file,'utf8');
const statementProcessing=read('app/(app)/statements/[id]/StatementProcessing.tsx');

// 1. Active status polling never POSTs /api/process and only reads status JSON.
{
 const pollingBlocks=[...statementProcessing.matchAll(/startVisiblePolling\(([\s\S]*?), pollIntervalMs\);/g)];
 assert.equal(pollingBlocks.length,2,'fallback and lightweight JSON polling blocks found');
 const fallbackPolling=pollingBlocks[0][1];
 assert.doesNotMatch(fallbackPolling,/fetch\(|startProcessing|\/api\/process|resume\(/,'the fallback polling callback only refreshes route data');
 assert.match(fallbackPolling,/router\.refresh\(\)/);
 const jsonPolling=pollingBlocks[1][1];
 const fetchCalls=[...jsonPolling.matchAll(/fetch\(([\s\S]*?)\);/g)];
 assert.equal(fetchCalls.length,1,'the polling callback performs exactly one read-only status fetch');
 assert.match(fetchCalls[0][1],/\/api\/upload\/status\?mode=job&documentId=/,'the polling fetch targets only the read-only job status endpoint');
 assert.doesNotMatch(jsonPolling,/method\s*:\s*['"](?:POST|PUT|PATCH|DELETE)['"]|startProcessing|\/api\/process|resume\(/i,'the polling callback never mutates or dispatches /api/process');
 assert.match(jsonPolling,/if\s*\(!stillActive\)[\s\S]*?router\.refresh\(\)/,'route refresh runs only on transition out of an active state');
 assert.equal((statementProcessing.match(/fetch\('\/api\/process'/g)??[]).length,1,'one explicit dispatch, reachable only from a user action');
 for(const file of ['app/components/ProcessingStatus.tsx','app/(app)/dashboard/DashboardLive.tsx'])assert.doesNotMatch(read(file),/\/api\/process/,file+' only reads status');
 console.log('PASS active polling makes zero POST /api/process calls');
}

// 2. Manual recovery only after the server's lease_until deadline has expired.
{
 const now=Date.parse('2026-12-18T10:00:00Z');
 const future='2026-12-18T10:00:30Z',past='2026-12-18T09:59:59Z',exactly='2026-12-18T10:00:00Z';
 assert.equal(isLeaseExpired(future,now),false);
 assert.equal(isLeaseExpired(past,now),true);
 assert.equal(isLeaseExpired(exactly,now),true);
 assert.equal(isLeaseExpired(null,now),false,'no lease is not an expired lease');
 assert.equal(isLeaseExpired('not a date',now),false);
 assert.equal(manualRecoveryAvailable({status:'processing',leaseUntil:future},now),false,'a live lease is never recoverable, however old the last write');
 assert.equal(manualRecoveryAvailable({status:'processing',leaseUntil:past},now),true);
 assert.equal(manualRecoveryAvailable({status:'queued',leaseUntil:past},now),false,'a queued job is not judged by a stale lease field');
 const minutesAgo=m=>new Date(now-m*60_000).toISOString();
 assert.equal(manualRecoveryAvailable({status:'queued',updatedAt:minutesAgo(1)},now),false,'a freshly queued job is still inside the pickup grace');
 assert.equal(manualRecoveryAvailable({status:'queued',updatedAt:minutesAgo(10)},now),true,'a never-claimed queued job whose delivery was lost is recoverable');
 assert.equal(manualRecoveryAvailable({status:'queued',updatedAt:minutesAgo(30),nextAttemptAt:minutesAgo(-5)},now),false,'a scheduled retry in the future is not stuck');
 assert.equal(manualRecoveryAvailable({status:'queued',updatedAt:minutesAgo(30),nextAttemptAt:minutesAgo(5)},now),true,'a retry slot that passed unclaimed is recoverable');
 assert.equal(manualRecoveryAvailable({status:'queued'},now),false,'no server timestamp means no guess');
 assert.equal(manualRecoveryAvailable({status:'completed',updatedAt:minutesAgo(99)},now),false);
 assert.equal(manualRecoveryAvailable({status:'processing',leaseUntil:null},now),false);
 assert.equal(manualRecoveryAvailable({status:'processing',leaseUntil:past},null),false,'unknown clock never offers recovery');
 assert.match(statementProcessing,/manualRecoveryAvailable\(\{status, leaseUntil: job\?\.lease_until, nextAttemptAt: job\?\.next_attempt_at, updatedAt: job\?\.updated_at\}, clock\)/);
 assert.doesNotMatch(statementProcessing,/Date\.parse\(job\?\.updated_at/,'recovery is not inferred from time since the last write');
 console.log('PASS stale-lease recovery appears only after lease_until expires');
}

// 3. Duplicate deliveries never replay sealed checkpoints.
{
 const now=Date.parse('2026-12-18T10:00:00Z');
 const chunk=(page,status,startedSecondsAgo=null)=>({page_start:page,status,started_at:startedSecondsAgo===null?null:new Date(now-startedSecondsAgo*1000).toISOString()});
 const state=Array.from({length:100},(_,i)=>chunk(i+1,i<18?'completed':'queued'));
 assert.deepEqual(pendingPageNumbers(state,now).slice(0,3),[19,20,21]);
 assert.equal(pendingPageNumbers(state,now).length,82);
 assert.ok(pendingPageNumbers(state,now).every(page=>page>18),'sealed pages are never selected');
 // A second delivery arriving while another worker is reading pages 19-21 skips them.
 const claimed=state.map(c=>c.page_start>=19&&c.page_start<=21?{...c,status:'processing',started_at:new Date(now-5000).toISOString()}:c);
 assert.deepEqual(pendingPageNumbers(claimed,now).slice(0,3),[22,23,24]);
 assert.equal(isFreshlyClaimed(chunk(19,'processing',5),now),true);
 assert.equal(isFreshlyClaimed(chunk(19,'processing',31),now),false,'an abandoned claim becomes available again');
 assert.equal(isFreshlyClaimed(chunk(19,'processing',null),now),false);
 // Redelivery after everything is sealed has nothing to read.
 assert.deepEqual(pendingPageNumbers(state.map(c=>({...c,status:'completed'})),now),[]);
 assert.equal(carryoverSourcePage([19,20]),18);
 assert.equal(carryoverSourcePage([1,2]),null);
 assert.equal(carryoverSourcePage([]),null);
 const job=read('lib/processing/statement-job.ts');
 assert.match(job,/windowPages\(\)/,'only pending pages of the delivery window are rendered');
 assert.match(job,/status\.in\.\(queued,failed,retrying\),and\(status\.eq\.processing,started_at\.lt\./,'the page claim is a conditional update that a sealed page cannot satisfy');
 assert.match(job,/countChunks\('completed'\)\) < totalChunks[\s\S]*?const durableChunks=await loadChunks\(true\)/,'ciphertext is loaded once, after every page is sealed');
 assert.match(job,/neq\('status','completed'\)[\s\S]*?\.limit\(deliveryWindowPages\)/,'each delivery reads a bounded window of pending pages, not every page row');
 console.log('PASS duplicate queue deliveries do not replay sealed checkpoints');
}

// Telemetry copy comes from server fields, not from the progress percentage.
{
 const now=Date.parse('2026-12-18T10:00:08Z');
 assert.equal(savedPagesLabel({completedPages:18,totalPages:100}),'Saved 18 of 100 pages');
 assert.equal(savedPagesLabel({completedPages:1,totalPages:1}),'Saved 1 of 1 page');
 assert.equal(savedPagesLabel({completedPages:5,totalPages:null}),null);
 assert.deepEqual(pageCounts({completedPages:500,totalPages:100}),{completed:100,total:100});
 assert.equal(ageLabel('2026-12-18T10:00:00Z',now,'Last checkpoint'),'Last checkpoint 8s ago');
 assert.equal(ageLabel('2026-12-18T10:00:07Z',now,'Last checkpoint'),'Last checkpoint just now');
 assert.equal(ageLabel('2026-12-18T09:57:00Z',now,'Last checkpoint'),'Last checkpoint 3m ago');
 assert.equal(ageLabel(null,now,'Last checkpoint'),null);
 assert.equal(workerStateLabel({status:'queued'},now),'Waiting for worker lease');
 assert.equal(workerStateLabel({status:'processing',leaseUntil:'2026-12-18T10:05:00Z',currentPage:19},now),'Reading page 19');
 assert.equal(workerStateLabel({status:'processing',leaseUntil:'2026-12-18T09:00:00Z'},now),'Worker lease expired; recovery is available');
 assert.equal(workerStateLabel({status:'queued',blockedReason:'provider_rate_limited'},now),'Waiting for AI capacity (rate limited)');
 assert.equal(workerStateLabel({status:'completed'},now),null);
 const status=read('app/components/ProcessingStatus.tsx');
 assert.doesNotMatch(status,/29\s*\*|30\)\/29|safeProgress-30/,'the 30 + floor(29 * pages / total) inversion is gone');
 const worker=read('lib/processing/statement-job.ts');
 assert.match(worker,/current_page:chunk\.page_start,total_pages:telemetryTotalPages/);
 console.log('PASS telemetry copy: saved pages, checkpoint age and worker state come from server fields');
}

// Queue time model.
{
 const {PROCESSING_CONFIG}=await import('../lib/processing/config.ts');
 assert.equal(PROCESSING_CONFIG.pagesPerMicroBatch,6);
 assert.equal(PROCESSING_CONFIG.visionConcurrency,6);
 assert.equal(PROCESSING_CONFIG.workerWallClockBudgetMs,150000);
 assert.equal(PROCESSING_CONFIG.jobDeadlineMs,270000);
 assert.equal(PROCESSING_CONFIG.visionCallCapMs,45000);
 assert.ok(PROCESSING_CONFIG.workerWallClockBudgetMs+PROCESSING_CONFIG.visionCallCapMs+30000<PROCESSING_CONFIG.jobDeadlineMs,'B + T + checkpoint write fits inside D');
 assert.ok(PROCESSING_CONFIG.jobDeadlineMs<300000,'D is inside the 300 s function window');
 console.log('PASS 6-page slices fit the 300 s queue window with buffer for checkpoint, lease and next message');
}

// Idempotent upload identity.
{
 const ws='3f1b0f0e-9d52-4c4e-8a77-0b8f2d6c1a11',req='7c0f2c64-6a36-4b8e-9c3d-1d2a5b7e8f90',hash='a'.repeat(64);
 const first=await deriveUploadDocumentId(ws,req,hash);
 assert.equal(first,await deriveUploadDocumentId(ws,req,hash),'same key, same document');
 assert.equal(first,await deriveUploadDocumentId(ws.toUpperCase(),req.toUpperCase(),hash));
 assert.match(first,/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.notEqual(first,await deriveUploadDocumentId(ws,'8c0f2c64-6a36-4b8e-9c3d-1d2a5b7e8f90',hash));
 assert.notEqual(first,await deriveUploadDocumentId(ws,req,'b'.repeat(64)));
 assert.notEqual(first,await deriveUploadDocumentId('4f1b0f0e-9d52-4c4e-8a77-0b8f2d6c1a11',req,hash));
 await assert.rejects(()=>deriveUploadDocumentId(ws,'nope',hash),/invalid_upload_identity/);
 await assert.rejects(()=>deriveUploadDocumentId(ws,req,'short'),/invalid_upload_identity/);
 assert.equal(classifyUploadState(null,null),'preparation_pending');
 assert.equal(classifyUploadState({status:'awaiting_upload'},{status:'queued',stage:'awaiting_upload'}),'transfer_in_progress');
 assert.equal(classifyUploadState({status:'queued'},{status:'queued',stage:'queued',attempts:0,started_at:null}),'finalization_pending');
 assert.equal(classifyUploadState({status:'queued'},{status:'queued',stage:'dispatched',attempts:0}),'dispatched');
 assert.equal(classifyUploadState({status:'processing'},{status:'processing',stage:'cloudflare_vision',attempts:1}),'dispatched');
 const prepare=read('app/api/upload/prepare/route.ts'),upload=read('app/api/upload/route.ts');
 for(const source of [prepare,upload])assert.match(source,/deriveUploadDocumentId/);
 assert.match(upload,/detectPdfEncryption\(fileEntry\)/);
 assert.doesNotMatch(upload,/new TextDecoder\('latin1'\)\.decode\(new Uint8Array\(await fileEntry\.arrayBuffer/,'no whole-file decode in the upload route');
 console.log('PASS upload identity is deterministic per (workspace, request, source hash)');
}

// Bounded PDF scanning.
{
 const pad=n=>' '.repeat(n);
 const plain=new Blob(['%PDF-1.7\n',pad(500_000),'trailer << /Root 1 0 R >>\n%%EOF']);
 assert.equal(await detectPdfEncryption(plain),false);
 const trailerEncrypted=new Blob(['%PDF-1.7\n',pad(900_000),'trailer << /Root 1 0 R /Encrypt 5 0 R >>\n%%EOF']);
 assert.equal(await detectPdfEncryption(trailerEncrypted),true,'encryption is found in the trailer window');
 const headerEncrypted=new Blob(['%PDF-1.7\n<< /Linearized 1 /Encrypt 9 0 R >>\n',pad(900_000),'%%EOF']);
 assert.equal(await detectPdfEncryption(headerEncrypted),true,'encryption is found in the header window');
 const buried=new Blob(['%PDF-1.7\n',pad(400_000),'<< /Encrypt 5 0 R >>',pad(400_000),'%%EOF']);
 assert.equal(await detectPdfEncryption(buried),false,'only the header and trailer windows are read');
 // Page markers straddling a 1 MiB slice boundary are counted exactly once.
 const slice=1024*1024,marker='/Type /Page ';
 const parts=['%PDF-1.7\n',marker,pad(slice-9-marker.length-6),marker.slice(0,6)];
 const text=parts.join('')+marker.slice(6)+pad(10)+'/Type /Pages /Count 2 '+marker+pad(100);
 assert.equal(await scanPdfPageCount(new Blob([text])),3,'two page objects (one on the boundary) and one more; /Pages is excluded');
 assert.deepEqual(await inspectPdfMetadata(new Blob([text])),{pageCount:3,passwordRequired:false});
 assert.deepEqual(await inspectPdfMetadata(trailerEncrypted),{pageCount:null,passwordRequired:true});
 console.log('PASS bounded PDF inspection: header/trailer encryption windows and slice-boundary page counts');
}

// 5. Streaming SHA-256 matches node:crypto at every padding and slice boundary.
{
 for(const size of [0,1,55,56,63,64,65,119,120,127,128,1000,4*1024*1024-1,4*1024*1024,4*1024*1024+1,9*1024*1024+17]){
  const data=randomBytes(size);
  const expected=createHash('sha256').update(data).digest('hex');
  const chunked=new Sha256();for(let at=0;at<size;at+=777)chunked.update(data.subarray(at,Math.min(size,at+777)));
  assert.equal(chunked.hex(),expected,'chunked '+size);
  assert.equal(await sha256HexOfBlob(new Blob([data])),expected,'file '+size);
 }
 console.log('PASS streaming SHA-256 equals node:crypto for 16 sizes, including 4 MiB slice and 64-byte block edges');
}
