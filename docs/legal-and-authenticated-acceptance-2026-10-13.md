# Legal, public-page and authenticated workflow acceptance — 13 October 2026

This is a source-level and production-response audit, **not legal certification, authenticated visual acceptance or production processing certification**.

## Changes in this release

- Terms, Privacy and Refunds now show the 13 October policy revision, with synchronized signup and in-account acceptance versions.
- Added `20261013184500_legal_policy_consent_20261013.sql`: accepts the new paired terms/privacy version and adult confirmation; permits the previous 11 October version only until 20 October 2026 UTC for already-open tabs. Historical acceptance records are preserved, and service-side trigger grants remain restricted.
- Subscription language recognizes provider-configured finite billing cycles. No claim of perpetual auto-renewal, tax registration, guaranteed refunds or active paid checkout.
- Privacy copy no longer treats the unverified supplier name/address/grievance officer as supplied, represents Cloudflare customer-content controls as provider claims rather than Bankverto certification, and qualifies storage/backups/deletion completion.
- Necessary cookies are not financial-data consent; material AI and upload notices remain separate. The 30-day browser session cookie claim remains aligned to code.
- Anonymous `/admin` and `/admin/*` now return private 404 instead of the earlier sign-in redirect. Authenticated non-owners remain denied by the owner-verified layout.
- New release tests cover public legal links, supplier disclosure guards, policy migration compatibility and actual proxy responses for anonymous private routes.

## Verification evidence

| Surface | Evidence | Result |
| --- | --- | --- |
| Terms / Privacy / Refunds / Cookies / Support | Public production GET/scrape on 13 October | All responded and contained expected core headings; revised copy requires post-deploy recheck |
| Public home and pricing | Live production check after PR #110 | Correct current Personal Free 2/50 and CA Free 2/40 quotas; paid checkout blocked |
| Anonymous authentication | Live requests to dashboard, transactions, CA clients and settings | Redirect to login with safe internal return route |
| Anonymous admin | Live request previously redirected to login | Fixed in source; rerun live after deployment and confirm status 404 |
| Protected tables | Read-only Supabase system catalog query | RLS enabled for documents, transactions, CA clients, workspaces, legal acceptance, support and billing tables |
| Populated financial workflows | Database inventory at audit time: 1 user, 2 workspaces, 0 documents, 0 transactions, 0 CA clients | **Not acceptance tested**; cannot infer accuracy from empty-state tests |
| Source file retention | Two unreferenced private bucket objects, no matching document rows | Still open; retain until owner and retention requirements are verified (web issue #109) |
| OCR yearly statement | Authentic 129-row source not available as a current processing job | Source-specific reconciliation and four-page failure still open (processing issue #97) |
| Mobile/tablet | Source responsive rules and release contract tests; attempted external visual browser check timed out | **Not certified** for authenticated populated UI at 320, 375, 768, 1024 widths |

## Launch safeguards and external facts still missing

1. Supplier's legally responsible name, required public address/contact, grievance officer, GST treatment and invoicing details must be verified. Do not invent them. Paid checkout stays blocked.
2. Verify production financial-data processing permissions, transfer/privacy agreements, operational security logs (including the relevant CERT-In log retention and incident-response requirements), and Vercel commercial hosting rights. No free-tier usage implies contractual compliance.
3. Review the E-Commerce (Amendment) Rules, 2026 once effective on 1 January 2027 as announced by the Ministry; consumer-service applicability must not be dismissed just because this is SaaS.
4. Recheck session persistence, client invitations, CA manager/client isolation, statement deletion, exports, processing retry and billing with authorized populated test accounts. Do not use real private financial documents as fixtures in public GitHub.
5. Exercise phone/tablet responsive layouts with signed-in Personal/CA users and populated, empty, loading and failure states. A green build does not substitute for screenshot acceptance.
6. Test an isolated Razorpay test environment, including payment authorization, webhook, renewal, cancellation, credit purchase and refund, before permitting paid checkout.

## Regulatory/provider references reviewed

- Government of India DPDP commencement notification: https://egazette.gov.in/WriteReadData/2025/267647.pdf
- Consumer grievances: https://consumeraffairs.gov.in/pages/consumer-protection-acts
- September 2026 amendments announced effective January 2027: https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2308759
- CERT-In Directions: https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf
- Cloudflare Workers AI data use: https://developers.cloudflare.com/workers-ai/platform/data-usage/
- Vercel hosting Terms: https://vercel.com/legal/terms
- Razorpay finite subscription cycles: https://github.com/razorpay/markdown-docs/blob/master/payments/payment-gateway/s2s-integration/subscriptions.md

No claim of certified legal compliance, unrestricted model usage or verified cross-border transfer safeguards is made here.
