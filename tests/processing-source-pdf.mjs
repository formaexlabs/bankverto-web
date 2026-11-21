import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {createStatementWorkersAi} from '../lib/processing-workers-ai.mjs';
import {readStatementPdf} from '../lib/processing-source-pdf.ts';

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
});

test('sends the rendered page to vision and stops after a provider error', async context => {
  const bytes = Buffer.from(fixturePdf());
  const manifest = {byteSize: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')};
  const fetch = context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(String(url), /\/accounts\/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\/ai\/run\/@cf\/google\//);
    const body = JSON.parse(options.body);
    const image = body.messages[0].content[1].image_url.url;
    assert.equal(Buffer.from(image.split(',')[1], 'base64').readUInt16BE(), 0xffd8);
    return new Response(null, {status: 429});
  });
  const provider = createStatementWorkersAi({
    BANKVERTO_GEMMA_ACCOUNT_ID: 'a'.repeat(32),
    BANKVERTO_GEMMA_API_TOKEN: 'test-vision',
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32),
    BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN: 'test-description',
  });
  await assert.rejects(async () => {
    for await (const page of readStatementPdf(bytes, manifest, 1)) {
      await provider.extractPage(page.jpeg);
    }
  }, {message: 'provider_rate_limited'});
  assert.equal(fetch.mock.callCount(), 1);
});
