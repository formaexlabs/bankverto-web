# Cloudflare Workers AI

Set `BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID` and `BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN` on Vercel for transaction descriptions. Keep the existing Money Insights credentials. Statement vision uses the server-only `GROQ_API_KEY` and optional `BANKVERTO_GROQ_VISION_MODEL` override.

Vercel Queues dispatches statement jobs. The worker renders PDFs locally, decrypts protected PDFs within the worker, and sends only acknowledged statement page images for extraction. The same worker imports structured bank exports locally.

Configure the Supabase service role and a distinct `BANKVERTO_PROCESSING_INPUT_KEY` of 64 hexadecimal characters in the Vercel server environment. The key protects temporary PDF passwords and statement interpretation settings. Review Cloudflare usage and model limits in the provider dashboard.
