/**
 * Central operational parameters for statement processing.
 *
 * Values here replace scattered env flags. ai-accounts.ts already reads the neuron limits; the call
 * sites (statement-job.ts, semantic-batches.mjs) are migrated
 * to it one at a time, each with its tests, so behavior never changes silently.
 */
export const PROCESSING_CONFIG = {
  gemmaModel: '@cf/google/gemma-4-26b-a4b-it',
  maxActiveJobs: 2, // concurrent statement jobs (was BANKVERTO_PROCESSING_MAX_ACTIVE)
  visionPoolSize: 4, // concurrent page extractions per job (was BANKVERTO_VISION_CONCURRENCY)
  pagesPerMicroBatch: 3, // keeps each serverless invocation short on 300+ page PDFs
  structuredRowsPerBatch: 100, // CSV/XLSX/OFX/XML/MT940 chunk size
  semanticPatternsPerBatch: 35, // deduplicated counterparties per enrichment call
  dailyNeuronLimitPerAccount: 10_000, // Workers AI free-tier cap per account (resets 00:00 UTC)
  failoverNeuronThreshold: 9_500, // cross-account failover at 95% of the daily cap
  workerCallTimeoutMs: 25_000, // per-call timeout budget
  maxTransientRetries: 3, // only for HTTP 429/502/503/504 or fence lease expiry
  transientRetryBackoffMs: [5_000, 15_000, 45_000],
} as const;

export type ProcessingConfig = typeof PROCESSING_CONFIG;
