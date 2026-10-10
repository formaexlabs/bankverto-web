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

Production credentials and an AI Money Assistant answer using an empty synthetic
date range were verified on 10 October 2026. A full live statement is still
required to verify the enrichment tool contract and statement accuracy.

## Token consumption and compact enrichment

Processing release `0.12.23` uses compact enrichment prompt `v14`. It keeps full
Unicode merchant identities and every review/confidence flag, sends identical
evidence strings once per row, removes the duplicate output example, and maps
short response keys/category/type codes back to the strict canonical validator.
Source narrations and financial values remain immutable. Every row still needs
validated AI enrichment; there is no deterministic-only completion path.

Healthy checkpoint ranges now attempt all 18 rows before subdivision. Invalid
or timed-out responses still split into smaller ranges, with the learned limit
and each successful child saved encrypted for subsequent worker continuations.
Exact validated ranges may be reused only inside the same leased job, with
all source, financial, category, model and prompt context matching. The bounded
cache is never shared between users, workspaces or jobs. Completed encrypted
checkpoints seed this same-job reuse on continuation. Name matching alone cannot
reuse a result. The new prompt/checkpoint version invalidates earlier contexts.

Numeric-only `cloudflare_ai_usage` events report request attempts, reported
input/output tokens, cached tokens, reasoning tokens and a nominal list-rate
neuron estimate. Reasoning is included in output tokens and is not counted
twice. Missing usage is marked by `reported < requests`; a timeout may consume
provider compute even when no usage response reaches Bankverto. Successful
encrypted range checkpoints retain provider usage. Slice logs count new calls
only, avoiding overlap between parent and child checkpoints. A checkpoint
resume or exact-range reuse consumes no new inference tokens.

The neuron estimate uses 18,182 neurons per million input tokens and 27,273 per
million output tokens. It does not invent a cached-input discount for this
model. Cloudflare supports discounted prefix caching on select models; support,
actual cache hits and a model-specific rate must be established before reporting
discounted consumption. No paid gateway or model is enabled.

### Offline comparison

The synthetic 1,000-row fixture measured serialized payload content with
`o200k_harmony` (development-only `tiktoken` 0.14.0):

| Metric | Previous format/ranges | Compact format/ranges |
| --- | ---: | ---: |
| Successful first-attempt calls | 222 | 56 |
| Serialized input tokens | 599,002 | 168,842 |
| Serialized result tokens | 94,388 | 62,780 |
| Combined serialized tokens | 693,390 | 231,622 |
| Nominal neuron projection | 13,465.30 | 4,782.08 |

This is about 67% fewer serialized tokens and 64% fewer projected neurons for
the fixture. It makes zero provider calls and does not measure Cloudflare
template overhead, hidden reasoning, identity refinements, retries, cache
discounts or real-bank quality. It is not a promised yearly-statement average.
Use actual runtime usage for capacity planning after authorized live statements.

Reproduce with `tests/ai_token_benchmark.py --baseline-ai /tmp/before-ai.py` and
`PYTHONPATH=.`; extract `/tmp/before-ai.py` from commit
`c4d360383bd33ba75808d3c61ac448cc9067c452` using `git show`. `tiktoken` is optional
and is not a production dependency; without it, the comparison reports bytes.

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
- [Prefix caching and usage accounting](https://developers.cloudflare.com/workers-ai/features/prompt-caching/)
