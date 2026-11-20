import {createClient} from '@/lib/supabase/server';
import {extractGemmaPage, gemmaCredentials, GemmaError, gemmaPilotAvailable, MAX_PAGES_PER_RUN, MAX_PDF_BYTES} from '@/lib/gemma-ocr';
import {openGemmaPdf, renderGemmaPage} from '@/lib/gemma-ocr-pdf';

export const runtime = 'nodejs';
export const maxDuration = 300;

function reply(body: unknown, status = 200) {
  return Response.json(body, {status, headers: {'Cache-Control': 'private, no-store'}});
}

function positiveInteger(value: FormDataEntryValue | null) {
  return typeof value === 'string' && /^\d{1,6}$/.test(value) ? Number(value) : 0;
}

export async function POST(request: Request) {
  if (!gemmaPilotAvailable()) return reply({error: 'not_found'}, 404);
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({error: 'invalid_origin'}, 403);
  const supabase = await createClient();
  const {data: {user}, error: authError} = await supabase.auth.getUser();
  if (authError || !user) return reply({error: 'unauthorized'}, 401);
  const {data: admin, error: adminError} = await supabase.rpc('is_admin');
  if (adminError || admin !== true) return reply({error: 'not_found'}, 404);

  const credentials = gemmaCredentials();
  if (!credentials) return reply({error: 'provider_not_configured'}, 503);
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size <= 0) return reply({error: 'content_length_required'}, 411);
  if (size > MAX_PDF_BYTES + 32_768) return reply({error: 'pdf_too_large'}, 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get('pdf');
  const start = positiveInteger(form?.get('start') ?? null);
  const count = positiveInteger(form?.get('count') ?? null);
  if (!(file instanceof File) || file.size < 5 || start < 1 || count < 1 || count > MAX_PAGES_PER_RUN) {
    return reply({error: 'invalid_pdf_or_range'}, 400);
  }
  if (file.size > MAX_PDF_BYTES) return reply({error: 'pdf_too_large'}, 413);
  if (await file.slice(0, 5).text() !== '%PDF-') return reply({error: 'invalid_pdf'}, 400);

  const quota = await supabase.rpc('consume_api_quota', {p_bucket: 'processing'});
  if (quota.error) return reply({error: 'quota_unavailable'}, 503);
  if (quota.data !== true) return reply({error: 'rate_limited'}, 429);

  const pages: Array<{page: number} & Awaited<ReturnType<typeof extractGemmaPage>>> = [];
  const task = openGemmaPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const document = await task.promise;
    if (start > document.numPages) return reply({error: 'page_out_of_range', pageCount: document.numPages}, 422);
    const last = Math.min(document.numPages, start + count - 1);
    for (let page = start; page <= last; page++) {
      let image: Buffer;
      try {
        image = await renderGemmaPage(document, page);
      } catch {
        return reply({pages, pageCount: document.numPages, failedPage: page, error: 'page_render_failed'});
      }
      try {
        pages.push({page, ...await extractGemmaPage(image, credentials)});
      } catch (error) {
        return reply({pages, pageCount: document.numPages, failedPage: page,
          error: error instanceof GemmaError ? error.code : 'provider_failed'});
      }
    }
    return reply({pages, pageCount: document.numPages, nextPage: last < document.numPages ? last + 1 : null});
  } catch (error) {
    return reply({error: error instanceof Error && error.name === 'PasswordException' ? 'encrypted_pdf' : 'invalid_pdf'}, 422);
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
