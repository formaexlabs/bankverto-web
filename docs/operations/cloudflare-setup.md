# Cloudflare Workers AI

Set `BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID` and `BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN` on Vercel for transaction descriptions. Keep the existing Money Insights credentials. Statement vision uses `BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID` and `BANKVERTO_VISION_CLOUDFLARE_API_TOKEN` with `@cf/google/gemma-4-26b-a4b-it`. Set `BANKVERTO_VISION_TIMEOUT_MS=120000` in Vercel (this is also the code default when unset); values from 10000 to 180000 are accepted and invalid values use the fallback. Choose it with the execution budget in mind: a worker invocation has a 250-second job deadline and will only start another page while at least `timeout + 20s` remains, then hands the remaining pages to a fresh invocation (the status card shows "Continuing with saved pages", redelivered after about 5 seconds). A short deadline fails slow pages: 60000 hard-failed a real 7-page statement on page 6 with `provider_timeout`. A long deadline wastes the budget: 180000 leaves room for only one or two pages per invocation. Failed paid extraction is not automatically replayed; a manual resume reuses every saved page checkpoint.

Vercel Queues dispatches statement jobs. The worker renders PDFs locally, decrypts protected PDFs within the worker, and sends only acknowledged statement page images for extraction. The same worker imports structured bank exports locally.

Configure the Supabase service role and a distinct `BANKVERTO_PROCESSING_INPUT_KEY` of 64 hexadecimal characters in the Vercel server environment. The key protects temporary PDF passwords and statement interpretation settings. Review Cloudflare usage and model limits in the provider dashboard.


### Gemma-first visual extraction contract

Gemma is the only document-reading authority for PDF and image inputs in both workspaces. No Clef classification or estimated counts, deterministic region stitching, application running-balance enforcement, or inferred cross-row date ordering is used. Optional detail images and adjacent source evidence are supplied to Gemma only on explicit recovery; the model owns interpretation. Monetary serialization and mandatory page checkpoints remain infrastructure contracts. Statement-level net arithmetic and ambiguous balance labels are advisory metadata, never conversion blockers. The extracted ledger is marked model_extracted, not independently verified. Do not automatically replay prior paid requests. Existing complete authenticated checkpoints can be reused on explicit recovery after an old reconciliation rejection. Native structured formats retain their separate import contract.

## Large statements (hundreds of pages)

- Pages are read by a concurrent pool (`BANKVERTO_VISION_CONCURRENCY`, default 4, max 8). Each page is sealed and checkpointed as soon as it finishes; rows are assembled in page order afterwards.
- Transient provider errors (timeout, 429, unreachable, malformed output) are retried up to 3 times per page with backoff (`BANKVERTO_VISION_RETRY_BASE_MS`, default 1500).
- When the ~250s invocation budget is spent, unfinished pages return to the queue and the job yields (`continuing`) and is redelivered after 5s; completed pages are never re-read. Consecutive yields with no progress are capped at 6 by `processing_jobs.stalled_yields`.
- Apply migration `20261130090000_large_statement_budgeted_yield.sql` BEFORE deploying this worker.
- Lower concurrency if Cloudflare Workers AI returns frequent 429s. Vercel Pro (800s functions) increases pages per invocation but is not required.
