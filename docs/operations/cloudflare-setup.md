# Cloudflare Workers AI

Set `BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID` and `BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN` on Vercel for transaction descriptions. Keep the existing Money Insights credentials. Statement vision uses `BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID` and `BANKVERTO_VISION_CLOUDFLARE_API_TOKEN` with `@cf/google/gemma-4-26b-a4b-it`. Set `BANKVERTO_VISION_TIMEOUT_MS=180000` in Vercel for a 180-second per-page vision deadline. If unset, the code fallback remains 120000; values from 10000 to 180000 are accepted and invalid values use the fallback. The 250-second job deadline remains the hard upper bound and takes precedence. Failed paid extraction is not automatically replayed.

Vercel Queues dispatches statement jobs. The worker renders PDFs locally, decrypts protected PDFs within the worker, and sends only acknowledged statement page images for extraction. The same worker imports structured bank exports locally.

Configure the Supabase service role and a distinct `BANKVERTO_PROCESSING_INPUT_KEY` of 64 hexadecimal characters in the Vercel server environment. The key protects temporary PDF passwords and statement interpretation settings. Review Cloudflare usage and model limits in the provider dashboard.


### Gemma-first visual extraction contract

Gemma is the only document-reading authority for PDF and image inputs in both workspaces. No Clef classification or estimated counts, deterministic region stitching, application running-balance enforcement, or inferred cross-row date ordering is used. Optional detail images and adjacent source evidence are supplied to Gemma only on explicit recovery; the model owns interpretation. Monetary serialization and mandatory page checkpoints remain infrastructure contracts. Statement-level net arithmetic and ambiguous balance labels are advisory metadata, never conversion blockers. The extracted ledger is marked model_extracted, not independently verified. Do not automatically replay prior paid requests. Existing complete authenticated checkpoints can be reused on explicit recovery after an old reconciliation rejection. Native structured formats retain their separate import contract.
