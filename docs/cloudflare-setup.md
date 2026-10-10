# Cloudflare Workers AI setup for Bankverto

Verified against Cloudflare's official documentation on 10 October 2026.

## Free plan and billing

Workers AI includes 10,000 neurons per day on Workers Free. No credit card is
required to start. This is a shared account allowance, not an allowance for each
Bankverto user. Usage resets at 00:00 UTC / 05:30 IST. On the free plan,
exhaustion causes requests to fail rather than billing overages.

Bankverto uses `@cf/openai/gpt-oss-20b`, which is not listed among the models
requiring paid billing. Keep Workers Free selected. Do not upgrade to Workers
Paid or buy AI Gateway credits for this integration. No DNS transfer, Worker
deployment, Cloudflare hosting migration, or paid model is required: the existing
Vercel processing service calls the account-scoped REST API directly.

## Configure your account

1. Create or sign in to a [Cloudflare account](https://dash.cloudflare.com/).
2. Open **Workers AI → Use REST API**.
3. Select **Create a Workers AI API Token**, review the prefilled permissions and
   restrict it to the Bankverto account. Copy the token once. A manually created
   token needs **Workers AI: Read** and **Workers AI: Edit** for that account.
4. Copy **Account ID**. It is the 32-character account identifier, not a Zone ID.
5. In Vercel's **bankverto-processing → Settings → Environment Variables**, set
   the following for Production and Preview. Store the token as sensitive.

| Variable | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare Account ID |
| `CLOUDFLARE_API_TOKEN` | Your scoped Workers AI API token |
| `CLOUDFLARE_AI_MODEL` | `@cf/openai/gpt-oss-20b` |
| `CLOUDFLARE_RPM_LIMIT` | `120` |
| `AI_TIMEOUT_SECONDS` | `45` |
| `AI_MAX_BATCH` | `18` |

6. Redeploy the processing project after adding credentials. Do not put either
   credential in a `NEXT_PUBLIC_` variable or in the web project. The existing
   processing URL, shared secret, database credentials and queue configuration
   remain required.
7. Check `/health`: `ai_enrichment.provider` must be `cloudflare_workers_ai` and
   `ai_enrichment.configured` must be `true`. This verifies configuration only;
   upload a small authorized statement to verify token permissions, provider
   responses, finalization, balances and readable names end to end.

Do not paste the API token into a public issue, screenshot or committed file.

## Quotas and recovery

The global database limiter is shared by enrichment, identity refinement and
opt-in assistant answers. Its default is 120 RPM and it caps configuration at
300 RPM. Cloudflare's actual limits remain authoritative.

Provider error 3036 pauses further AI calls across workers until the next daily
reset. Existing validated batches stay encrypted and durable; processing shows
a recoverable capacity message and can be retried after reset. It does not
purchase capacity, silently skip required enrichment, or fall back to another
provider/model. Temporary capacity errors and HTTP 408 timeouts remain retryable.

Cloudflare credentials were not available during the cutover. Mocked provider
contracts and database/OCR checks do not establish live Cloudflare accuracy.
The first live statement is still required after credentials are configured.

The API trial has been removed from runtime code. Historical migrations and
completed transaction provenance remain historical. Retiring the Vercel key does
not revoke a token in its original provider account; revoke unused keys there.

## Official references

- [Workers AI product: no credit card required](https://www.cloudflare.com/products/workers-ai/)
- [Pricing and paid-only model exceptions](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [REST API account and token setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)
- [GPT-OSS-20B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/)
- [OpenAI-compatible account endpoint](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)
- [Quota/capacity error codes](https://developers.cloudflare.com/workers-ai/platform/errors/)
