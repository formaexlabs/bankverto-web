function envInt(name: string, fallback: number, min: number, max: number) {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

export const PROCESSING_CONFIG = {
  gemmaModel: "@cf/google/gemma-4-26b-a4b-it",
  descriptionPrimaryModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  descriptionFallbackModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  pagesPerMicroBatch: envInt('BANKVERTO_VISION_CONCURRENCY', 6, 1, 16), // Pages prepared and read in parallel per slice (Tier 2 fallback; matches Dec 16 5cedb75b)
  structuredRowsPerBatch: 100,        // CSV/XLSX/OFX/XML/MT940 batch size
  semanticPatternsPerBatch: 30,       // Deduplicated counterparties per enrichment call
  dailyNeuronLimitPerAccount: 10000,  // Cloudflare Workers AI free tier cap per account (resets 00:00 UTC)
  failoverNeuronThreshold: 9500,      // Trigger cross-account failover at 95% daily usage
  workerCallTimeoutMs: 25000,         // Per-call timeout budget
  visionCallTimeoutMs: 55000,         // Vision extraction per-page timeout budget
  // Time model (Vercel Hobby + Fluid compute allows 300 s per invocation):
  //   workerWallClockBudgetMs (B)  no new page attempt starts after this
  //   visionCallCapMs (T)          hard cap for one provider call
  //   jobDeadlineMs (D)            everything is aborted here, still before maxDuration (M)
  //   B + T + checkpoint write (~30 s) < D < M   ->   150 + 45 + 30 = 225 < 270 < 300
  //   The remaining ~45 s before M is kept for lease release, checkpoint flush and the next-message publish.
  workerWallClockBudgetMs: 150000,
  visionCallCapMs: 45000,             // AbortSignal.timeout(45000) per page attempt
  jobDeadlineMs: 270000,
  maxPagesPerInvocation: 1000,        // Bounded by time, not by a page count
  deliveryWindowPages: envInt('BANKVERTO_DELIVERY_WINDOW_PAGES', 40, 3, 100), // Pending pages one queue delivery reads from the database
  finalizeBaseReserveMs: 25000,       // Time kept for the atomic ledger write ...
  finalizeReservePer500RowsMs: 5000,  // ... plus this much per 500 saved rows
  maxTransientRetries: 3,             // Retries ONLY for HTTP 429/5xx or fence lease expiration
  maxActiveJobs: 2,                   // Global active processing job gate
  workspaceActiveCap: 1,              // Active jobs one workspace may hold while another workspace waits
  visionConcurrency: envInt('BANKVERTO_VISION_CONCURRENCY', 6, 1, 16), // Pages extracted concurrently per slice (matches Dec 16 5cedb75b)
  visionRetryBaseMs: 800,             // Base jittered backoff for transient provider retries
  maxPdfPages: 1000,                  // Upper page cap aligned with 1,000-page scale
} as const;
