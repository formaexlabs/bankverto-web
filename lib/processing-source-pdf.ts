import {createHash} from 'node:crypto';
import {createCanvas} from '@napi-rs/canvas';
import {join, sep} from 'node:path';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';

function openStatementPdf(data: Uint8Array, password?: string) {
  const base = join(process.cwd(), 'node_modules', 'pdfjs-dist');
  return getDocument({
    data,
    password,
    cMapUrl: join(base, 'cmaps') + sep,
    standardFontDataUrl: join(base, 'standard_fonts') + sep,
    wasmUrl: join(base, 'wasm') + sep,
    enableXfa: false,
    useSystemFonts: false,
    stopAtErrors: true,
    maxImageSize: 25_000_000,
  });
}

async function renderStatementPage(document: Awaited<ReturnType<typeof openStatementPdf>['promise']>, pageNumber: number) {
  const page = await document.getPage(pageNumber);
  try {
    const size = page.getViewport({scale: 1});
    if (!(Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0)) throw new Error('invalid_page_size');
    const viewport = page.getViewport({scale: 1750 / Math.max(size.width, size.height)});
    const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
    await page.render({canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff'}).promise;
    return canvas.toBuffer('image/jpeg', 86);
  } finally {
    page.cleanup();
  }
}

type SourceManifest = {byteSize: number; sha256: string};

/** Read the authenticated storage manifest's PDF in order. Closing the iterator
 * on an extraction error releases PDF.js resources without processing later pages. */
export async function* readStatementPdf(
  bytes: Buffer,
  manifest: SourceManifest,
  maxPages: number,
  password?: string,
) {
  if (bytes.length !== manifest.byteSize ||
      createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) {
    throw new Error('source_checksum_mismatch');
  }
  if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('invalid_pdf_source');
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new Error('invalid_page_limit');

  const task = openStatementPdf(Uint8Array.from(bytes), password);
  try {
    const document = await task.promise;
    if (document.numPages > maxPages) throw new Error('statement_page_limit');
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      yield {pageNumber, pageCount: document.numPages, jpeg: await renderStatementPage(document, pageNumber)};
    }
  } finally {
    await task.destroy();
  }
}
