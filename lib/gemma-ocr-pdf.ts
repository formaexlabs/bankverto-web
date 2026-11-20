import {createCanvas} from '@napi-rs/canvas';
import {createRequire} from 'node:module';
import {dirname, join, sep} from 'node:path';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';

const requireFromApp = createRequire(join(process.cwd(), 'package.json'));

export function openGemmaPdf(data: Uint8Array) {
  const base = dirname(requireFromApp.resolve('pdfjs-dist/package.json'));
  return getDocument({
    data,
    cMapUrl: join(base, 'cmaps') + sep,
    standardFontDataUrl: join(base, 'standard_fonts') + sep,
    wasmUrl: join(base, 'wasm') + sep,
    enableXfa: false,
    useSystemFonts: false,
    stopAtErrors: true,
    maxImageSize: 25_000_000,
  });
}

export async function renderGemmaPage(document: Awaited<ReturnType<typeof openGemmaPdf>['promise']>, pageNumber: number) {
  const page = await document.getPage(pageNumber);
  try {
    const size = page.getViewport({scale: 1});
    if (!(size.width > 0 && size.height > 0)) throw new Error('invalid_page_size');
    const viewport = page.getViewport({scale: 1750 / Math.max(size.width, size.height)});
    const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
    await page.render({canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff'}).promise;
    return canvas.toBuffer('image/jpeg', 86);
  } finally {
    page.cleanup();
  }
}
