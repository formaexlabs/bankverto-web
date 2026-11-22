import {createHash} from 'node:crypto';
import {createCanvas} from '@napi-rs/canvas';
import {join, sep} from 'node:path';
import sharp from 'sharp';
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

async function renderStatementPage(document: Awaited<ReturnType<typeof openStatementPdf>['promise']>, pageNumber: number, maxSide: number) {
  const page = await document.getPage(pageNumber);
  try {
    const size = page.getViewport({scale: 1});
    if (!(Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0)) throw new Error('invalid_page_size');
    const viewport = page.getViewport({scale: maxSide / Math.max(size.width, size.height)});
    const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
    await page.render({canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff'}).promise;
    return canvas.toBuffer('image/jpeg', 86);
  } finally {
    page.cleanup();
  }
}

export type SourceManifest = {byteSize: number; sha256: string};

function verifyStatementSource(bytes: Buffer, manifest: SourceManifest) {
  if (bytes.length !== manifest.byteSize ||
      createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) {
    throw new Error('source_checksum_mismatch');
  }
}

export async function readStatementImage(bytes: Buffer, manifest: SourceManifest, mime: string, highDetail = false) {
  verifyStatementSource(bytes, manifest);
  const image = sharp(bytes, {limitInputPixels:25_000_000, failOn:'warning'});
  const metadata = await image.metadata();
  if ((mime === 'image/png' ? metadata.format !== 'png' : mime !== 'image/jpeg' || metadata.format !== 'jpeg') ||
      (metadata.pages ?? 1) !== 1 || !metadata.width || !metadata.height) throw Error('invalid_image_source');
  const maxSide = highDetail ? 2500 : 1750;
  const jpeg = await image.autoOrient().flatten({background:'#ffffff'})
    .resize({width:maxSide,height:maxSide,fit:'inside',withoutEnlargement:true}).jpeg({quality:86}).toBuffer();
  return {pageNumber:1,pageCount:1,jpeg};
}

export async function renderStructuredStatementCrop(bytes: Buffer, manifest: SourceManifest, pageNumber: number, box: unknown) {
  verifyStatementSource(bytes, manifest);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || !box || typeof box !== 'object') return null;
  const persisted = box as Record<string, unknown>;
  const {x0,y0,x1,y1} = persisted;
  if (persisted.coordinate_system !== 'pdf_points_bottom_left' ||
      typeof x0 !== 'number' || typeof y0 !== 'number' || typeof x1 !== 'number' || typeof y1 !== 'number' ||
      ![x0,y0,x1,y1].every(Number.isFinite) || x0 < 0 || y0 < 0 || x1 <= x0 || y1 <= y0) return null;
  const task = openStatementPdf(Uint8Array.from(bytes));
  try {
    const document = await task.promise;
    if (pageNumber > document.numPages) return null;
    const page = await document.getPage(pageNumber);
    try {
      const scaleOne = page.getViewport({scale:1});
      const longest = Math.max(scaleOne.width,scaleOne.height);
      if (!Number.isFinite(longest) || longest <= 0) return null;
      const viewport = page.getViewport({scale:Math.min(2, 2200 / longest)});
      const [a,b] = viewport.convertToViewportPoint(x0,y0);
      const [c,d] = viewport.convertToViewportPoint(x1,y1);
      const left = Math.max(0,Math.floor(Math.min(a,c)-18)), right = Math.min(Math.ceil(viewport.width),Math.ceil(Math.max(a,c)+18));
      const top = Math.max(0,Math.floor(Math.min(b,d)-12)), bottom = Math.min(Math.ceil(viewport.height),Math.ceil(Math.max(b,d)+12));
      if (right<=left || bottom<=top) return null;
      const canvas = createCanvas(right-left,bottom-top);
      await page.render({canvas:canvas as unknown as HTMLCanvasElement,viewport,
        transform:[1,0,0,1,-left,-top],background:'#ffffff'}).promise;
      return canvas.toBuffer('image/png');
    } finally {page.cleanup();}
  } finally {await task.destroy();}
}

/** Read the authenticated storage manifest's PDF in order. Closing the iterator
 * on an extraction error releases PDF.js resources without processing later pages. */
export async function* readStatementPdf(
  bytes: Buffer,
  manifest: SourceManifest,
  maxPages: number,
  password?: string,
  highDetail = false,
) {
  verifyStatementSource(bytes, manifest);
  if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('invalid_pdf_source');
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new Error('invalid_page_limit');

  const task = openStatementPdf(Uint8Array.from(bytes), password);
  try {
    const document = await task.promise;
    if (document.numPages > maxPages) throw new Error('statement_page_limit');
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      yield {pageNumber, pageCount: document.numPages, jpeg: await renderStatementPage(document, pageNumber, highDetail ? 2500 : 1750)};
    }
  } finally {
    await task.destroy();
  }
}
