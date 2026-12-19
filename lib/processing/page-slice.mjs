// Pure helpers that decide which pages a queue delivery may read. Sealed (completed)
// checkpoints are never selected, and a page another worker claimed moments ago is
// left alone, so a duplicate queue delivery cannot replay paid extraction.
export const FRESH_CLAIM_MS = 30_000;

export function isFreshlyClaimed(chunk, now = Date.now(), freshMs = FRESH_CLAIM_MS) {
  if (!chunk || chunk.status !== 'processing') return false;
  const started = Date.parse(chunk.started_at ?? '');
  return Number.isFinite(started) && now - started < freshMs;
}

/** Page numbers (1-based) this delivery may render and extract, in page order. */
export function pendingPageNumbers(chunks, now = Date.now()) {
  const pages = [];
  for (const chunk of chunks) {
    if (chunk.status === 'completed' || isFreshlyClaimed(chunk, now)) continue;
    pages.push(chunk.page_start);
  }
  return pages;
}

/** The page whose saved closing balance carries into the first pending page. */
export function carryoverSourcePage(pendingPages) {
  const first = pendingPages[0];
  return Number.isSafeInteger(first) && first > 1 ? first - 1 : null;
}
