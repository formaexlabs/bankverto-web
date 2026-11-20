import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Module from 'node:module';
import ts from 'typescript';
import {checkGemmaRows, extractGemmaPage, GemmaError, gemmaPilotAvailable, parseGemmaRows} from '../lib/gemma-ocr.ts';
import {openGemmaPdf, renderGemmaPage} from '../lib/gemma-ocr-pdf.ts';

test('checks exact decimal arithmetic in both statement orders', () => {
  const rows = parseGemmaRows('```json\n[["2026-11-02","GROCERY","-0.10","1,002.10"],["2026-11-01","CREDIT","+2.20","1002.20"]]\n```');
  assert.equal(rows[0][3], '1002.10');
  assert.equal(rows[1][2], '2.20');
  const checks = checkGemmaRows(rows);
  assert.deepEqual(checks.reverse, {checked: 1, mismatches: 0});
  assert.deepEqual(checks.forward, {checked: 1, mismatches: 1});
  assert.equal(checkGemmaRows(parseGemmaRows('[[null,"",null,null]]')).rowsWithMissingFields, 1);
  assert.equal(parseGemmaRows('[[null,"WITHDRAWAL","100.08 DR",null]]')[0][2], '-100.08');
  assert.equal(parseGemmaRows('[[null,"DEPOSIT","525.10 CR",null]]')[0][2], '525.10');
  for (const text of ['[[null,"line","1.00",1]]','[["2026-02-30","line","1",null]]',
    '[[null,"line","1.00",null,"footer"]]','[[null,"line","1,70",null]]',
    '[[null,"line","-1.00 CR",null]]','[[null,"line","+1.00 DR",null]]']) {
    assert.throws(() => parseGemmaRows(text), {message: 'invalid_output'});
  }
});

test('sends an image using the server credential and rejects unfinished output', async context => {
  const account = 'a'.repeat(32);
  const token = 'synthetic-token';
  const fetch = context.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(String(url), `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/google/gemma-4-26b-a4b-it`);
    assert.equal(init.headers.Authorization, 'Bearer ' + token);
    const body = JSON.parse(init.body);
    assert.equal(body.messages[0].content[1].image_url.url, 'data:image/jpeg;base64,SlBFRw==');
    assert.equal(body.store, false);
    assert.equal(body.chat_template_kwargs.enable_thinking, false);
    return Response.json({success: true, result: {choices: [{finish_reason: 'length'}]}});
  });
  await assert.rejects(extractGemmaPage(Buffer.from('JPEG'), {account, token}), {message: 'output_truncated'});
  assert.equal(fetch.mock.callCount(), 1);
});

function fixturePdf() {
  const contents = '0 g 10 10 50 60 re f\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 200] /Resources << >> /Contents 4 0 R >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}endstream`,
  ];
  let source = '%PDF-1.4\n';
  const index = objects.map((object, i) => {
    const offset = source.length;
    source += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  return new Uint8Array(Buffer.from(source + `xref\n0 5\n0000000000 65535 f \n${index.join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${source.length}\n%%EOF\n`));
}

test('renders a PDF page to JPEG', async () => {
  const task = openGemmaPdf(fixturePdf());
  try {
    const document = await task.promise;
    assert.equal(document.numPages, 1);
    const jpeg = await renderGemmaPage(document, 1);
    assert.equal(jpeg.readUInt16BE(), 0xffd8);
    assert(jpeg.length > 1000);
  } finally {
    await task.destroy();
  }
});

test('admin endpoint returns completed pages and does not retry a provider failure', async () => {
  let admin = false;
  let enabled = false;
  const called = [];
  const source = await readFile(new URL('../app/api/admin/gemma-ocr/route.ts', import.meta.url), 'utf8');
  const routeModule = new Module('gemma-pilot-route');
  routeModule.require = path => {
    if (path === '@/lib/supabase/server') return {createClient: async () => ({
      auth: {getUser: async () => ({data: {user: {id: 'owner'}}, error: null})},
      rpc: async method => ({data: method === 'is_admin' ? admin : true, error: null}),
    })};
    if (path === '@/lib/gemma-ocr') return {
      GemmaError, MAX_PDF_BYTES: 4_000_000, MAX_PAGES_PER_RUN: 4, gemmaCredentials: () => ({}),
      gemmaPilotAvailable: () => enabled,
      extractGemmaPage: async image => {
        called.push(image[0]);
        if (image[0] === 2) throw new GemmaError('provider_rate_limited');
        return {rows: []};
      },
    };
    if (path === '@/lib/gemma-ocr-pdf') return {
      openGemmaPdf: () => ({promise: Promise.resolve({numPages: 3}), destroy: async () => {}}),
      renderGemmaPage: async (_document, page) => Buffer.from([page]),
    };
    throw Error('Unexpected import ' + path);
  };
  routeModule._compile(ts.transpileModule(source, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }}).outputText, 'gemma-pilot-route');
  function request(origin = 'https://bankverto.example') {
    const body = new FormData();
    body.append('pdf', new File([fixturePdf()], 'fixture.pdf'));
    body.append('start', '1');
    body.append('count', '3');
    return new Request('https://bankverto.example/api/admin/gemma-ocr', {
      method: 'POST', body, headers: {origin, 'content-length': '2000'},
    });
  }
  assert.equal((await routeModule.exports.POST(request())).status, 404);
  enabled = true;
  assert.equal((await routeModule.exports.POST(request('https://elsewhere.example'))).status, 403);
  assert.equal((await routeModule.exports.POST(request())).status, 404);
  assert.deepEqual(called, []);
  admin = true;
  const response = await routeModule.exports.POST(request());
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), {pages: [{page: 1, rows: []}], pageCount: 3,
    failedPage: 2, error: 'provider_rate_limited'});
  assert.deepEqual(called, [1, 2]);
});

test('production credentials cannot activate the pilot', () => {
  assert.equal(gemmaPilotAvailable({VERCEL_ENV: 'production', BANKVERTO_GEMMA_API_TOKEN: 'test'}), false);
  assert.equal(gemmaPilotAvailable({VERCEL_ENV: 'preview', NODE_ENV: 'production'}), true);
  assert.equal(gemmaPilotAvailable({NODE_ENV: 'development'}), true);
  assert.equal(gemmaPilotAvailable({NODE_ENV: 'production'}), false);
});
