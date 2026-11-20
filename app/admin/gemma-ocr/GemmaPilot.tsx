'use client';

import {useState, type FormEvent} from 'react';

type Page = {
  page: number;
  rows: [string | null, string, string | null, string | null][];
  usage: {neurons: number | null; inputTokens: number | null; outputTokens: number | null};
  milliseconds: number;
  checks: {rowsWithMissingFields: number; forward: Chain; reverse: Chain};
};
type Chain = {checked: number; mismatches: number};
type Result = {pages?: Page[]; pageCount?: number; nextPage?: number | null; failedPage?: number; error?: string};

const errors: Record<string, string> = {
  encrypted_pdf: 'Use a locally unlocked copy of the PDF.',
  invalid_pdf: 'The PDF could not be opened.',
  invalid_pdf_or_range: 'Choose a PDF and a valid page range.',
  pdf_too_large: 'Choose a PDF under 4 MB.',
  page_out_of_range: 'The first requested page is past the end of the PDF.',
  page_render_failed: 'The page could not be rendered.',
  provider_not_configured: 'Configure the Gemma account in Vercel.',
  provider_access_denied: 'Cloudflare rejected access. Check the account ID and token permissions.',
  provider_rate_limited: 'Cloudflare reached a usage or capacity limit.',
  provider_unreachable: 'The Cloudflare request timed out or the service was unreachable.',
  provider_failed: 'Cloudflare could not finish the request.',
  output_truncated: 'Gemma reached its output limit on this page.',
  invalid_output: 'Gemma returned rows outside the expected format.',
  rate_limited: 'The pilot request limit has been reached.',
};

export default function GemmaPilot({maxPages}: {maxPages: number}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [start, setStart] = useState('1');

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch('/api/admin/gemma-ocr', {method: 'POST', body: data, cache: 'no-store'});
      const body: Result | null = await response.json().catch(() => null);
      if (body?.pages?.length) {
        const completed = body.pages;
        setPages(previous => {
          const byNumber = new Map(previous.map(page => [page.page, page]));
          for (const page of completed) byNumber.set(page.page, page);
          return [...byNumber.values()].sort((a, b) => a.page - b.page);
        });
      }
      setResult(body ?? {error: response.status === 413 ? 'pdf_too_large' : 'request_failed'});
    } catch {
      setResult({error: 'request_failed'});
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="card">
      <p className="muted">The selected pages are rendered and sent to Cloudflare for OCR. Extracted rows are shown here for review and are not saved to either workspace.</p>
      <form onSubmit={run}>
        <p><label>Statement PDF <input type="file" name="pdf" accept=".pdf,application/pdf" required disabled={busy} onChange={() => {
          setPages([]);
          setResult(null);
          setStart('1');
        }} /></label></p>
        <p><label>First page <input type="number" name="start" value={start} onChange={event => setStart(event.target.value)} min={1} max={999999} required disabled={busy} /></label></p>
        <p><label>Number of pages <input type="number" name="count" defaultValue={1} min={1} max={maxPages} required disabled={busy} /></label></p>
        <button className="btn primary" disabled={busy}>{busy ? 'Reading pages…' : 'Run Gemma OCR'}</button>
      </form>
      <div aria-live="polite">
        {result?.error && <p className="status warn">{result.failedPage ? `Page ${result.failedPage}. ` : ''}{errors[result.error] ?? 'The pilot request could not finish.'}</p>}
        {result?.pageCount != null && <p className="muted">{result.pageCount} pages in the PDF.</p>}
        {(result?.failedPage ?? result?.nextPage) != null && <button type="button" className="btn" disabled={busy} onClick={() => setStart(String(result?.failedPage ?? result?.nextPage))}>
          {result?.failedPage ? 'Set first page to the failed page' : 'Set first page to the next page'}
        </button>}
      </div>
    </section>
    {pages.map(page => <section className="card" key={page.page}>
      <h2>Page {page.page}</h2>
      <p className="muted">{page.rows.length} candidate rows · {page.usage.neurons?.toFixed(2) ?? 'Unknown'} Neurons · {(page.milliseconds / 1000).toFixed(1)} seconds</p>
      <p className="muted">Missing fields in {page.checks.rowsWithMissingFields} rows. Running-balance mismatches in printed order {page.checks.forward.mismatches}/{page.checks.forward.checked}, reverse order {page.checks.reverse.mismatches}/{page.checks.reverse.checked}.</p>
      {page.rows.length > 0 && <div className="table-wrap"><table className="table">
        <thead><tr><th>Date</th><th>Original narration</th><th>Signed amount</th><th>Balance</th></tr></thead>
        <tbody>{page.rows.map(([date, narration, amount, balance], index) => <tr key={index}><td>{date ?? '—'}</td><td>{narration}</td><td>{amount ?? '—'}</td><td>{balance ?? '—'}</td></tr>)}</tbody>
      </table></div>}
    </section>)}
  </>;
}
