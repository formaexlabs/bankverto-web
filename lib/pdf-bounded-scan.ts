// Bounded PDF inspection. Nothing here decodes a whole file: encryption is read from the header and
// trailer windows only, and the page count is a streaming scan over fixed-size slices.
const WINDOW_BYTES = 256 * 1024;
const SLICE_BYTES = 1024 * 1024;
const OVERLAP = 32;
const PAGE_MARKER = /\/Type\s*\/Page\b(?!s)/g;

async function latin1(blob: Blob, start: number, end: number): Promise<string> {
  return new TextDecoder('latin1').decode(new Uint8Array(await blob.slice(start, end).arrayBuffer()));
}

/** /Encrypt lives in the trailer, an xref stream dictionary near the end, or (linearized) near the start. */
export async function detectPdfEncryption(blob: Blob): Promise<boolean> {
  const size = blob.size;
  const head = await latin1(blob, 0, Math.min(size, WINDOW_BYTES));
  if (/\/Encrypt\b/.test(head)) return true;
  if (size <= WINDOW_BYTES) return false;
  return /\/Encrypt\b/.test(await latin1(blob, Math.max(WINDOW_BYTES, size - WINDOW_BYTES), size));
}

/** Counts page objects slice by slice (1 MiB at a time) and yields between slices. */
export async function scanPdfPageCount(blob: Blob, signal?: AbortSignal): Promise<number> {
  let count = 0;
  for (let start = 0; start < blob.size; start += SLICE_BYTES) {
    signal?.throwIfAborted();
    const from = Math.max(0, start - OVERLAP);
    const end = Math.min(blob.size, start + SLICE_BYTES);
    const text = await latin1(blob, from, end);
    // Each marker is counted by exactly one slice: the one whose range contains the marker's END.
    // A marker ending exactly at a slice end cannot be checked against its next character ("/Pages"),
    // so the following slice's overlap counts it instead.
    for (const match of text.matchAll(PAGE_MARKER)) {
      const markerEnd = from + match.index + match[0].length;
      if (markerEnd < start) continue;
      if (end < blob.size && markerEnd >= end) continue;
      count++;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return count;
}

export async function inspectPdfMetadata(blob: Blob, signal?: AbortSignal): Promise<{pageCount: number | null; passwordRequired: boolean}> {
  try {
    const passwordRequired = await detectPdfEncryption(blob);
    const pages = passwordRequired ? 0 : await scanPdfPageCount(blob, signal);
    return {pageCount: pages >= 1 && pages <= 1000 ? pages : null, passwordRequired};
  } catch {
    return {pageCount: null, passwordRequired: false};
  }
}
