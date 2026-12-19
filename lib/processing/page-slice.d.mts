export const FRESH_CLAIM_MS: number;
export function isFreshlyClaimed(
  chunk: {status?: string; started_at?: string | null} | null | undefined,
  now?: number,
  freshMs?: number,
): boolean;
export function pendingPageNumbers(
  chunks: ReadonlyArray<{status: string; page_start: number; started_at?: string | null}>,
  now?: number,
): number[];
export function carryoverSourcePage(pendingPages: readonly number[]): number | null;
