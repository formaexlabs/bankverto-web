# Cloudflare Workers AI setup for Bankverto

The standalone Modal OCR worker owns Cloudflare enrichment. The website uses the private Modal gateway for job dispatch.

1. Create a Workers AI API token scoped to the Bankverto Cloudflare account.
2. In Modal's `main` environment, configure the `bankverto-standalone-ai` secret with `BANKVERTO_AI_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
3. Deploy the standalone OCR worker using the [standalone OCR repository](https://github.com/formaexlabs/bankverto-ocr-standalone). The worker source selects the Cloudflare model.
4. Verify enrichment with an authorized synthetic statement. Check that the worker completes the job and preserves the source narration, transaction amounts and reconciliation evidence.

Keep provider credentials in Modal. Store gateway credentials separately in Vercel's server-only settings. Review Cloudflare usage and model limits in the provider dashboard.
