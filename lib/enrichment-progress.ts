export function enrichmentCoverageLabel(completed?: number | null, total?: number | null): string {
  if (!Number.isFinite(total) || !total || total <= 0) return "";
  const count = Math.min(100000, Math.floor(total));
  const done = Number.isFinite(completed) ? Math.max(0, Math.min(count, Math.floor(completed!))) : 0;
  return `${done.toLocaleString("en-US")} of ${count.toLocaleString("en-US")} transactions organised`;
}
