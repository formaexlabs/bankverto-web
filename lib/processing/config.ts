export const PROCESSING_CONFIG = {
  gemmaModel: "@cf/google/gemma-4-26b-a4b-it",
  descriptionPrimaryModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  descriptionFallbackModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  pagesPerMicroBatch: 2,              // Concurrent page extraction pool size
  structuredRowsPerBatch: 100,        // CSV/XLSX/OFX/XML/MT940 batch size
  semanticPatternsPerBatch: 30,       // Deduplicated counterparties per enrichment call
  dailyNeuronLimitPerAccount: 10000,  // Cloudflare Workers AI free tier cap per account (resets 00:00 UTC)
  failoverNeuronThreshold: 9500,      // Trigger cross-account failover at 95% daily usage
  workerCallTimeoutMs: 25000,         // Per-call timeout budget
  visionCallTimeoutMs: 60000,         // Vision extraction per-page timeout budget
  workerWallClockBudgetMs: 25000,     // Soft wall-clock cutoff per 25s micro-batch slice
  maxTransientRetries: 3,             // Retries ONLY for HTTP 429/5xx or fence lease expiration
  maxActiveJobs: 2,                   // Global active processing job gate
  visionConcurrency: 2,               // Pages extracted concurrently per batch
  visionRetryBaseMs: 1500,            // Base backoff for transient provider retries
  maxPdfPages: 1000,                  // Upper page cap aligned with 1,000-page scale
} as const;
