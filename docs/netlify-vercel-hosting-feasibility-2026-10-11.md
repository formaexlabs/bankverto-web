# Bankverto hosting split feasibility: Netlify web + Vercel processing
Updated 2026-10-11. **Architecture review only. No production migration approved or performed.**

## Decision
**Technically feasible after a queue/backend extraction, NOT a safe lift-and-shift.**
Netlify's OpenNext adapter supports App Router, SSR, server actions, route handlers and middleware in Next.js 16. Bankverto does not have a static-only frontend: its authenticated Next.js API routes perform real authorization, billing gates, consent, document uploads and transaction exports.

The frontend repository also owns Vercel Queues push-mode consumers registered in `vercel.json`:
- `/api/queues/process` on topic `bankverto-processing`
- `/api/queues/process-priority` on topic `bankverto-processing-priority`
- `/api/queues/export` on topic `bankverto-exports`

Their implementation uses `@vercel/queue` and `queue/v2beta` private triggers, not generic public HTTP webhooks. Moving the Next.js project to Netlify would not transfer these triggers; publishing from Netlify via the same server-side `@vercel/queue` integration must not be assumed to work. The Vercel Queues REST API requires project-scoped Vercel OIDC, not merely the public backend URL or the Supabase service key.

## Non-negotiable architecture before DNS migration
1. Keep the Python OpenDataLoader/Tesseract/Cloudflare enrichment service in its separately deployed processing repository. Preserve existing private internal worker and export operations.
2. Extract a trusted **Vercel-hosted queue gateway and all three Vercel Queue consumer routes**, with explicit `vercel.json` triggers and the same region, environment, topics and delivery semantics. Do not expose private consumer functions as public HTTP endpoints. Alternate queue/backlog technologies require separate security and cost review.
3. On Netlify's server-only Next.js routes, verify each caller through the Supabase session, perform existing workspace/job/entitlement checks, then dispatch via a secure authenticated Vercel gateway. Do not forward arbitrary client-supplied topic names, priority flags or unsigned workspace IDs. Have Vercel revalidate the trusted job's owner, state and entitlement or verify a short-lived signed single-job dispatch claim; do not trust a static shared token as proof of user permission.
4. Keep idempotency keys, atomic `prepare_processing_dispatch`, job leases, checkpoint resume, bounded retries and 3036 free-neuron pause. A queue acknowledgement on `paused` must not induce another chargeable Cloudflare call. Export jobs require the same isolation, signed storage upload, and snapshot consistency checks.
5. Protect communication between Netlify and Vercel; avoid browser-to-processing-service requests with a privileged secret. CORS cannot substitute for authorization. Browser storage must never receive `PROCESSING_SHARED_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, Cloudflare or Razorpay secrets. Do not put them in `NEXT_PUBLIC_` env vars.
6. Recheck Supabase Auth redirect allowlist: signup, login, PKCE `/auth/callback`, password recovery, invites and email links must use the Netlify canonical HTTPS origin and preserve httpOnly/SameSite/secure session cookies. Avoid cross-domain redirect loops and cookies scoped to the wrong hostname.
7. Port security headers and cache protections: `vercel.json` headers are Vercel-only. On Netlify reproduce CSP/other applicable headers, HSTS on verified HTTPS, nosniff, referrer policy, frame protection, no-store for authenticated responses and no CDN caching of finance pages. Verify OpenNext adapter middleware ordering.
8. Confirm Netlify server-rendered Next.js functions (not static-only export), memory, execution time, bandwidth, credit usage and deployment visibility. Never assume Netlify Free has unbounded traffic or a service-level agreement.
9. Set up a **separate non-production** Netlify site and an isolated Vercel queue-gateway deployment. Validate a synthetic 1-page and 12-month statement, password PDFs, intentional AI 429/3036 responses, retries, duplicate dispatches, workspace isolation, exports, session refresh and mobile/tablet UI. Do not benchmark provider infrastructure without any required permission.
10. Migrate canonical domain and OAuth/redirect URIs only after both branches pass controlled integration tests. Retain rollback to existing Vercel web deployment until real users' in-flight jobs and links are reconciled. Do not change DNS or keys as an exploratory step.

## Commercial / free-tier policy — deployment is not legal permission
- **Netlify Free**: credit-based Free includes 300 credits per month with hard stop / site pausing after usage exhaustion. Netlify support has previously allowed commercial projects on Free; review the **current applicable plan agreement and acceptable-use terms** for the specific account and finance SaaS use, rather than inferring a universal contractual guarantee. Its Open Source plan has different eligibility and is not appropriate for Bankverto.
- **Vercel Hobby**: expressly restricted to personal or noncommercial use. **Keeping the Python backend and gateway on Vercel Hobby does not resolve Bankverto's commercial permission blocker**, even if all UI traffic moves to Netlify. Confirm a permitted commercial plan or permitted alternative host *before* monetized launch. No payment upgrade is authorized by this review.
- **Cloudflare Workers AI**: the free daily account allowance remains shared by all queues. A second host does not duplicate or raise the allowance.
- **Supabase**: RLS, storage-path access rules, data retention, third-party financial data permissions, incident handling and processor terms remain independent launch gates.
- **Razorpay**: intentionally deferred and inactive. Do not turn on paid catalog or real payment methods as part of this hosting experiment.

## Acceptance matrix
| Area | Gate |
| --- | --- |
| Netlify build / SSR | Next 16 builds; private app routes render and never cache personal data |
| Supabase Auth | Production callback redirects, sessions, invites, login/logout and recovery pass |
| Processing queue | Normal + priority retain server-side entitlement checks and durable lease/idempotency |
| Export queue | CSV/XLSX and CA exports complete without duplicate output or cross-tenant access |
| Cloudflare limits | Daily capacity exhaustion yields recoverable pause, not endless queue deliveries |
| Browser UX | Authenticated phone/tablet/keyboard/screen reader QA passes on Netlify origin |
| Security | No privileged keys in client assets, gateway rejects unauthorized requests |
| Commercial | Independent provider-terms evidence for **each** hosting and AI service |

**Do not cut over until all rows have verified evidence.**
Official documentation (checked October 2026):
- https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/
- https://www.netlify.com/pricing/
- https://www.netlify.com/legal/self-serve-subscription-agreement/
- https://vercel.com/docs/queues
- https://vercel.com/docs/queues/api
- https://vercel.com/legal/terms
