import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sealPageCheckpoint,openPageCheckpoint,attachStatementHeader,restoreStatementHeader} from '../lib/processing/page-checkpoint.mjs';

process.env.BANKVERTO_PROCESSING_INPUT_KEY = 'a'.repeat(64);
const HEADER = 'HDFC BANK LTD\nAccount No XX4321\nStatement period 01-Apr-2026 to 30-Jun-2026';
const base = {workspaceId:'w',documentId:'d',jobId:'j',sha256:'s',model:'m',pageCount:3};
const bind = page => ({...base,page});
const pageData = n => ({rows:[[`2026-04-0${n}`,'UPI',`10.0${n}`,`${n}00.00`]],currency:'INR',openingBalance:null,closingBalance:`${n}00.00`});

// Mirrors one queue delivery: it starts with an empty in-memory header (a fresh worker), restores it from
// saved checkpoints, extracts only pending pages, and returns the header finalize would use.
function delivery({saved, pending, headerFromTextLayer}) {
  let header = '';
  const first = saved.get(1);
  if (first) header = restoreStatementHeader(header, openPageCheckpoint(bind(1), first));
  for (const page of pending) {
    if (page === 1 && headerFromTextLayer) header = headerFromTextLayer;
    const extracted = pageData(page);
    saved.set(page, sealPageCheckpoint(bind(page), page === 1 ? attachStatementHeader(extracted, header) : extracted));
  }
  return header;
}

// Delivery 1 extracts the header with page 1; deliveries 2 and 3 complete the file.
const saved = new Map();
assert.equal(delivery({saved, pending: [1], headerFromTextLayer: HEADER}), HEADER, 'delivery 1 reads the header');
assert.equal(delivery({saved, pending: [2], headerFromTextLayer: ''}), HEADER, 'delivery 2 restores the header');
assert.equal(delivery({saved, pending: [3], headerFromTextLayer: ''}), HEADER, 'delivery 3 restores the header');
// Finalize: every page already sealed, nothing pending, header still present.
assert.equal(delivery({saved, pending: [], headerFromTextLayer: ''}), HEADER, 'finalize restores the header with no pending pages');
for (const page of [1, 2, 3]) {
  const rows = openPageCheckpoint(bind(page), saved.get(page)).rows;
  assert.equal(rows.length, 1, `page ${page} rows are intact`);
}

// Persistence is encrypted with the rows, only on page 1, and an empty header is never stored or applied.
assert.equal(openPageCheckpoint(bind(2), saved.get(2)).statementHeader, undefined, 'only page 1 carries the header');
assert(!JSON.stringify(saved.get(1)).includes('HDFC'), 'header is sealed, not stored in plaintext');
assert.deepEqual(attachStatementHeader(pageData(1), ''), pageData(1), 'an empty header attaches nothing');
assert.equal(restoreStatementHeader(HEADER, {statementHeader: ''}), HEADER, 'an empty persisted header never overwrites a real one');
assert.equal(restoreStatementHeader('', {}), '', 'checkpoints written before this change restore to empty, as before');
assert.equal(attachStatementHeader(pageData(1), 'x'.repeat(2000)).statementHeader.length, 800);

// statement-job.ts must use the persisted header on every path that reads or finalizes page 1.
const job = fs.readFileSync(new URL('../lib/processing/statement-job.ts', import.meta.url), 'utf8');
assert.match(job, /attachStatementHeader\(extracted,statementHeaderText\)/, 'page 1 seal persists the header');
assert.match(job, /attachStatementHeader\(escalated, statementHeaderText\)/, 'escalated page 1 reseal keeps the header');
assert((job.match(/restoreStatementHeader\(/g) || []).length >= 3, 'pre-loop, sealed-page, and finalize reads restore the header');
assert.match(job, /if \(extractedHeader\.trim\(\)\) statementHeaderText = extractedHeader/, 'an empty page-1 read cannot blank the header');
console.log('PASS statement header text survives multi-delivery processing and finalize');
