import {AsyncLocalStorage} from 'node:async_hooks';
import {createHash} from 'node:crypto';
import {createCanvas} from '@napi-rs/canvas';
import {join, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
import {getDocument, type PDFPageProxy} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {assessPdfPageTextSanity} from './pdf-text-sanity.ts';

// PDF.js reports recoverable image omissions through console.warn when
// stopAtErrors is false. AsyncLocalStorage keeps warnings scoped to the page
// render that caused them, even when Vercel processes concurrent statements.
const pdfImageWarnings = new AsyncLocalStorage<string[]>();
const originalConsoleWarn = console.warn.bind(console);
console.warn = (...args: Parameters<typeof console.warn>) => {
  const warnings = pdfImageWarnings.getStore();
  const message = args.map(value => String(value)).join(' ');
  if (warnings && /Image exceeded maximum allowed size and was removed|Unable to decode (?:inline )?image|Image dimensions are missing, or not numbers/.test(message)) {
    warnings.push(message.slice(0, 500));
  }
  originalConsoleWarn(...args);
};

async function renderPdfPageWithImageValidation(render: () => Promise<void>) {
  const warnings: string[] = [];
  await pdfImageWarnings.run(warnings, render);
  if (warnings.length) {
    const error = new Error('statement_pdf_image_unreadable');
    Object.defineProperty(error, 'cause', {value: warnings[0]});
    throw error;
  }
}

function openStatementPdf(data: Uint8Array, password?: string) {
  const base = join(process.cwd(), 'node_modules', 'pdfjs-dist');
  return getDocument({
    data,
    password,
    cMapUrl: pathToFileURL(join(base, 'cmaps') + sep).href,
    standardFontDataUrl: pathToFileURL(join(base, 'standard_fonts') + sep).href,
    wasmUrl: pathToFileURL(join(base, 'wasm') + sep).href,
    enableXfa: false,
    useSystemFonts: false,
    stopAtErrors: false,
    // Bound embedded-image decoding; recoverable omissions are detected during page rendering.
    maxImageSize: 25_000_000,
    verbosity: 1,
  });
}

const maxVisionSide = 2500;
const maxPageTextLength = 8000;

async function readEmbeddedPageText(page: PDFPageProxy, tail=false) {
  try {
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      if(tail){text=(text+item.str+(item.hasEOL?'\n':' ')).slice(-maxPageTextLength);continue;}
      text += item.str.slice(0, maxPageTextLength - text.length);
      if (text.length >= maxPageTextLength) break;
      text += item.hasEOL ? '\n' : ' ';
    }
    return text.trim();
  } catch {
    // Image-only and unreadable text layers still use Cloudflare Gemma vision.
    return '';
  }
}

async function renderStatementPage(document: Awaited<ReturnType<typeof openStatementPdf>['promise']>, pageNumber: number) {
  const page = await document.getPage(pageNumber);
  try {
    const size = page.getViewport({scale: 1});
    if (!(Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0)) throw new Error('invalid_page_size');
    const viewport = page.getViewport({scale: maxVisionSide / Math.max(size.width, size.height)});
    const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
    try {
      await renderPdfPageWithImageValidation(() => page.render({canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff'}).promise);
      let jpeg = canvas.toBuffer('image/jpeg', 85);
      if (jpeg.length > 3_800_000) {
        jpeg = canvas.toBuffer('image/jpeg', 72);
      }
      const rawText = await readEmbeddedPageText(page);
      const sanity = assessPdfPageTextSanity(rawText);
      return {
        jpeg,
        text: sanity.sane ? rawText : '',
        textQuality: sanity.sane ? ('sane' as const) : ('vision_required' as const),
        textSanityReason: sanity.reason,
      };
    } finally {
      // Release the full-resolution raster now: only one page is ever rendered at a time,
      // and the JPEG is the only buffer that survives into the provider call.
      canvas.width = 1;
      canvas.height = 1;
    }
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

export async function readStatementImage(bytes: Buffer, manifest: SourceManifest, mime: string) {
  verifyStatementSource(bytes, manifest);
  const image = sharp(bytes, {limitInputPixels:25_000_000, failOn:'error'});
  const metadata = await image.metadata();
  if ((mime === 'image/png' ? metadata.format !== 'png' : mime !== 'image/jpeg' || metadata.format !== 'jpeg') ||
      (metadata.pages ?? 1) !== 1 || !metadata.width || !metadata.height) throw Error('invalid_image_source');
  const jpeg = await image.autoOrient().flatten({background:'#ffffff'})
    .resize({width:maxVisionSide,height:maxVisionSide,fit:'inside',withoutEnlargement:true}).jpeg({quality:86}).toBuffer();
  return {pageNumber:1,pageCount:1,jpeg,text:''};
}

export async function renderStructuredStatementCrop(bytes: Buffer, manifest: SourceManifest, pageNumber: number, box: unknown) {
  verifyStatementSource(bytes, manifest);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || !box || typeof box !== 'object') return null;
  const persisted = box as Record<string, unknown>;
  const {x0,y0,x1,y1} = persisted;
  if (persisted.coordinate_system !== 'pdf_points_bottom_left' ||
      typeof x0 !== 'number' || typeof y0 !== 'number' || typeof x1 !== 'number' || typeof y1 !== 'number' ||
      ![x0,y0,x1,y1].every(Number.isFinite) || x0 < 0 || y0 < 0 || x1 <= x0 || y1 <= y0) return null;
  const task = openStatementPdf(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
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
      await renderPdfPageWithImageValidation(() => page.render({canvas:canvas as unknown as HTMLCanvasElement,viewport,
        transform:[1,0,0,1,-left,-top],background:'#ffffff'}).promise);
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
  skipPageRender?: (pageNumber: number) => boolean,
  pageRange?: { start: number; end: number } | null,
  onlyPages?: ReadonlySet<number> | null,
) {
  verifyStatementSource(bytes, manifest);
  if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('invalid_pdf_source');
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new Error('invalid_page_limit');

  const task = openStatementPdf(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), password);
  (task as any).onPassword = (_update: unknown, reason: number) => {
    const err = new Error(reason === 2 ? 'Incorrect Password' : 'No password given');
    err.name = 'PasswordException';
    (err as any).code = reason === 2 ? 2 : 1;
    throw err;
  };
  try {
    const document = await task.promise.catch((err: any) => {
      if (err?.name === 'PasswordException' || /password/i.test(String(err?.message ?? ''))) {
        const normalized = new Error(String(err?.message || 'PasswordException'));
        normalized.name = 'PasswordException';
        (normalized as any).code = err?.code === 2 || /incorrect|wrong/i.test(String(err?.message ?? '')) ? 2 : 1;
        throw normalized;
      }
      throw err;
    });
    const startPage = pageRange && Number.isSafeInteger(pageRange.start) && pageRange.start >= 1
      ? pageRange.start
      : 1;
    const endPage = pageRange && Number.isSafeInteger(pageRange.end) && pageRange.end >= startPage
      ? Math.min(pageRange.end, document.numPages)
      : document.numPages;
    if (startPage > document.numPages || endPage < startPage) throw new Error('invalid_page_range');
    const selectedPageCount = endPage - startPage + 1;
    if (selectedPageCount > maxPages) throw new Error('statement_page_limit');
    for (let idx = 0; idx < selectedPageCount; idx++) {
      const pdfPageNumber = startPage + idx;
      const logicalPageNumber = idx + 1;
      // A delivery reads only its pending pages; saved pages are never touched again.
      if (onlyPages && !onlyPages.has(logicalPageNumber)) continue;
      // Completed pages are supplied by authenticated checkpoints; do not re-render them.
      const readBoundaryContext = async (includeImages=false) => {
        async function adjacentText(number:number, edge:'start'|'end') {
          if(number<startPage||number>endPage)return '';
          const adjacent=await document.getPage(number);
          try {
            const text=await readEmbeddedPageText(adjacent,edge==='end');
            return edge==='start'?text.slice(0,2000):text.slice(-2000);
          } finally {adjacent.cleanup();}
        }
        const context={previous:await adjacentText(pdfPageNumber-1,'end'),next:await adjacentText(pdfPageNumber+1,'start')};
        async function boundaryImage(number:number,edge:'start'|'end'){
          if(!includeImages||number<startPage||number>endPage)return undefined;
          const {jpeg}=await renderStatementPage(document,number);
          const {width,height}=await sharp(jpeg).metadata();
          if(!width||!height)return undefined;
          const cropHeight=Math.max(1,Math.ceil(height*0.25));
          return sharp(jpeg).extract({left:0,top:edge==='end'?height-cropHeight:0,width,height:cropHeight}).jpeg({quality:90}).toBuffer();
        }
        return {...context,previousImage:await boundaryImage(pdfPageNumber-1,'end'),nextImage:await boundaryImage(pdfPageNumber+1,'start')};
      };
      yield {pageNumber: logicalPageNumber, pdfPageNumber, pageCount: selectedPageCount, readBoundaryContext, ...(
        skipPageRender?.(logicalPageNumber) ? {jpeg:Buffer.alloc(0),text:''} : await renderStatementPage(document,pdfPageNumber)
      )};
    }
  } finally {
    await task.destroy();
  }
}


export async function renderPdfPagesByNumber(
  bytes: Buffer,
  manifest: SourceManifest,
  pageNumbers: number[],
  password?: string,
): Promise<Map<number, {jpeg: Buffer; text: string; textQuality: 'sane' | 'vision_required'}>> {
  verifyStatementSource(bytes, manifest);
  const rendered = new Map<number, {jpeg: Buffer; text: string; textQuality: 'sane' | 'vision_required'}>();
  const uniquePages = [...new Set(pageNumbers)].filter((n) => Number.isSafeInteger(n) && n >= 1);
  if (!uniquePages.length) return rendered;
  const task = openStatementPdf(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), password);
  try {
    const document = await task.promise;
    for (const pageNumber of uniquePages) {
      if (pageNumber > document.numPages) continue;
      const result = await renderStatementPage(document, pageNumber);
      rendered.set(pageNumber, {
        jpeg: result.jpeg,
        text: result.text,
        textQuality: result.textQuality,
      });
    }
    return rendered;
  } finally {
    await task.destroy();
  }
}

/** Overlapping full-width detail views, never independent ledgers. The original
 * page is also supplied so a row crossing the overlap is read exactly once. */
export async function renderPageDetailViews(jpeg:Buffer):Promise<Buffer[]> {
  const {width,height}=await sharp(jpeg,{limitInputPixels:25_000_000}).metadata();
  if(!width||!height||height<160)return [];
  const overlap=Math.ceil(height*0.10);
  const midpoint=Math.floor(height/2);
  const topEnd=Math.min(height,midpoint+overlap);
  const bottomStart=Math.max(0,midpoint-overlap);
  return Promise.all([
    sharp(jpeg).extract({left:0,top:0,width,height:topEnd}).jpeg({quality:95}).toBuffer(),
    sharp(jpeg).extract({left:0,top:bottomStart,width,height:height-bottomStart}).jpeg({quality:95}).toBuffer(),
  ]);
}
