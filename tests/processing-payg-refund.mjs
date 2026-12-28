import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// Strip the Next.js 'server-only' marker so the pure helper can run directly under Node.
const helperPath = new URL('../lib/processing/payg-refund.ts', import.meta.url);
const helperSource = fs
  .readFileSync(helperPath, 'utf8')
  .replace(/^\s*import\s+['"]server-only['"];?\s*$/m, '');
const compiled = ts.transpileModule(helperSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { refundDocumentPaygPages } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled, 'utf8').toString('base64')}`
);

const DOC_ID = '320c2fd3-0cbe-4147-aeb9-44469170beef';

// 1. Calls public.refund_document_payg_pages with exact p_document_id param
{
  const calls = [];
  const client = {
    async rpc(fn, args) {
      calls.push({ fn, args });
      return { data: 3, error: null };
    },
  };
  const ok = await refundDocumentPaygPages(client, DOC_ID);
  assert.equal(ok, true);
  assert.deepEqual(calls, [
    { fn: 'refund_document_payg_pages', args: { p_document_id: DOC_ID } },
  ]);
}

// 2. Empty documentId is a safe no-op
{
  let called = false;
  const client = {
    async rpc() {
      called = true;
      return { data: 0, error: null };
    },
  };
  const ok = await refundDocumentPaygPages(client, '');
  assert.equal(ok, false);
  assert.equal(called, false);
}

// 3. RPC error logs redacted warning (documentId + errorCode only, zero PII/message) and does not throw
{
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    const client = {
      async rpc() {
        return {
          data: null,
          error: { code: '57014', message: 'sensitive narration or email must not leak' },
        };
      },
    };
    const ok = await refundDocumentPaygPages(client, DOC_ID);
    assert.equal(ok, false);
  } finally {
    console.warn = origWarn;
  }
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][0], 'payg_refund_failed');
  assert.deepEqual(warnings[0][1], { documentId: DOC_ID, errorCode: '57014' });
  assert.equal(JSON.stringify(warnings).includes('sensitive'), false);
}

// 4. Thrown error is caught, errorCode is sanitized, and never blocks failure transition
{
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    const client = {
      async rpc() {
        throw Object.assign(new Error('raw stack message'), { code: 'bad code with spaces!' });
      },
    };
    const ok = await refundDocumentPaygPages(client, DOC_ID);
    assert.equal(ok, false);
  } finally {
    console.warn = origWarn;
  }
  assert.equal(warnings.length, 1);
  assert.deepEqual(warnings[0][1], { documentId: DOC_ID, errorCode: 'unknown' });
}

// 5. statement-job.ts contract: every terminal 'failed' transition routes through update()
//    which refunds ONLY when status === 'failed' && changed === true.
{
  const jobSrc = fs.readFileSync(
    new URL('../lib/processing/statement-job.ts', import.meta.url),
    'utf8',
  );
  assert.match(jobSrc, /import \{refundDocumentPaygPages\} from '\.\/payg-refund';/);

  const updateBlock = jobSrc.match(/async function update\([\s\S]*?\n  \}/);
  assert.ok(updateBlock, 'update() helper must exist in statement-job.ts');
  assert.match(
    updateBlock[0],
    /if \(status === 'failed' && changed\) \{\s*await refundDocumentPaygPages\(finish, job\.document_id\);\s*\}\s*return changed;/,
    'update() must refund only on confirmed terminal failed transition and still return changed',
  );

  // Confirm exactly one refund invocation inside statement-job.ts (centralized in update())
  assert.equal(
    (jobSrc.match(/refundDocumentPaygPages\(/g) || []).length,
    1,
    'refundDocumentPaygPages should be called solely from the centralized update() helper',
  );

  // Confirm all 7 terminal failed call sites go through update('failed', ...)
  const failedUpdates = jobSrc.match(/await update\('failed'/g) || [];
  assert.equal(
    failedUpdates.length,
    7,
    `expected 7 terminal update('failed', ...) sites in statement-job.ts, found ${failedUpdates.length}`,
  );

  // Confirm non-terminal update_processing_job sites never call refundDocumentPaygPages directly
  assert.equal(
    (jobSrc.match(/rpc\('update_processing_job'/g) || []).length,
    3,
    'unexpected extra direct update_processing_job RPC site; verify PAYG refund coverage',
  );
}

// 6. Confirm non-terminal chunk failure (persistChunk status: 'failed') does NOT invoke refund
{
  const jobSrc = fs.readFileSync(
    new URL('../lib/processing/statement-job.ts', import.meta.url),
    'utf8',
  );
  const persistChunkBlock = jobSrc.match(/function persistChunk\([\s\S]*?\n    \}/);
  assert.ok(persistChunkBlock, 'persistChunk() must exist');
  assert.equal(
    persistChunkBlock[0].includes('refundDocumentPaygPages'),
    false,
    'chunk-level failures must never refund PAYG pages directly',
  );
}

console.log('PASS PAYG refund helper and terminal-failure wiring verified');
