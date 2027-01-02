import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createTimeoutSignal} from '../lib/abort-signal.ts';

const require = createRequire(import.meta.url);

function loadTsx(filePath, mocks = {}) {
  const source = readFileSync(new URL('../' + filePath, import.meta.url), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true},
  }).outputText;
  const mod = {exports: {}};
  vm.runInNewContext(transpiled, {
    module: mod,
    exports: mod.exports,
    require: (id) => (Object.hasOwn(mocks, id) ? mocks[id] : require(id)),
    console,
    process,
    Buffer,
    URL,
    AbortController,
    AbortSignal,
    setTimeout,
    clearTimeout,
  });
  return mod.exports;
}

test('createTimeoutSignal works cleanly with and without Safari <18 AbortSignal.timeout/any', async () => {
  const native = createTimeoutSignal(250);
  assert.equal(native.signal.aborted, false);
  native.cleanup();

  const origTimeout = AbortSignal.timeout;
  const origAny = AbortSignal.any;
  try {
    AbortSignal.timeout = undefined;
    AbortSignal.any = undefined;
    const parent = new AbortController();
    const fallback = createTimeoutSignal(50, parent.signal);
    assert.equal(fallback.signal.aborted, false);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(fallback.signal.aborted, true);
    fallback.cleanup();

    const parent2 = new AbortController();
    const child2 = createTimeoutSignal(5000, parent2.signal);
    parent2.abort();
    assert.equal(child2.signal.aborted, true);
    child2.cleanup();
  } finally {
    AbortSignal.timeout = origTimeout;
    AbortSignal.any = origAny;
  }
});

test('StatementEvidenceReview renders calm singular/plural header, missing pills, grid labels, and Confirm row button', () => {
  const decimal = loadTsx('lib/decimal-format.ts');
  const EvidenceReview = loadTsx('app/components/StatementEvidenceReview.tsx', {
    'next/navigation': {useRouter: () => ({refresh() {}})},
    '@/lib/decimal-format': decimal,
    '@/lib/abort-signal': {createTimeoutSignal},
  }).default;

  const html = renderToStaticMarkup(
    React.createElement(EvidenceReview, {
      documentId: '11111111-1111-4111-8111-000000000001',
      total: 1,
      verified: 13,
      canComplete: true,
      checks: [],
      modelExtracted: true,
      rows: [
        {
          statement_sequence: 14,
          source_page: 4,
          merchant_raw: 'NEFT - Broken Term Deposit',
          description: 'NEFT - Broken Term Deposit',
          amount: null,
          direction: null,
          transaction_date: null,
          currency: 'INR',
          review_pending_fields: ['transaction_date', 'direction', 'amount'],
        },
      ],
    }),
  );

  assert.match(html, /1 row needs quick verification/);
  assert.match(html, /13 verified · 1 pending/);
  assert.match(html, /Date missing/);
  assert.match(html, /Debit\/Credit missing/);
  assert.match(html, /Amount missing/);
  assert.match(html, /placeholder="Verified against original PDF"/);
  assert.match(html, /Confirm row/);
  assert.doesNotMatch(html, /Amount not established|Reason for source confirmation/);
});

test('Audit fixes: root layout, StatementDetail, OptionalAnalytics, error.tsx, next.config.ts, and proxy.ts', () => {
  const rootLayout = readFileSync('app/layout.tsx', 'utf8');
  assert.doesNotMatch(rootLayout, /force-dynamic/);
  assert.doesNotMatch(rootLayout, /<script/i, 'root layout must not add inline scripts for theme sync');

  const motionProvider = readFileSync('app/components/MotionProvider.tsx', 'utf8');
  assert.match(motionProvider, /^['"]use client['"]/, 'MotionProvider must be a client component');
  assert.match(motionProvider, /useEffect\([\s\S]*?readClientTheme\(\)[\s\S]*?dataset\.theme\s*=\s*theme[\s\S]*?delete\s+document\.documentElement\.dataset\.theme/, 'MotionProvider must sync explicit bv_theme cookie on mount and leave system unset');
  assert.doesNotMatch(motionProvider, /<script/i, 'MotionProvider must not add inline scripts for theme sync');

  const themeToggle = readFileSync('app/components/ThemeToggle.tsx', 'utf8');
  assert.doesNotMatch(themeToggle, /useEffect\(/, 'ThemeToggle must not duplicate the bv_theme mount effect');

  const appLayout = readFileSync('app/(app)/layout.tsx', 'utf8');
  assert.match(appLayout, /force-dynamic/);

  const detail = readFileSync('app/(app)/statements/[id]/StatementDetail.tsx', 'utf8');
  assert.match(detail, /const size=100;/);
  assert.doesNotMatch(detail, /AI extracted these transactions.*status warn/);

  const analytics = readFileSync('app/components/OptionalAnalytics.tsx', 'utf8');
  assert.match(analytics, /let host = ""/);
  assert.match(analytics, /if \(document\.referrer\)/);

  const errorPage = readFileSync('app/error.tsx', 'utf8');
  assert.doesNotMatch(errorPage, /\/features/);

  const caErrorPage = readFileSync('app/(app)/ca/error.tsx', 'utf8');
  assert.match(caErrorPage, /\/ca\/clients/);

  const nextConfig = readFileSync('next.config.ts', 'utf8');
  assert.doesNotMatch(nextConfig, /node_modules\/ws/);

  const proxy = readFileSync('proxy.ts', 'utf8');
  assert.match(proxy, /isQuotaExemptReadEndpoint/);
  assert.match(proxy, /X-Robots-Tag/);
  assert.match(proxy, /Missing required Supabase environment variable/);
  assert.doesNotMatch(proxy, /NEXT_PUBLIC_SUPABASE_URL!/);
});
