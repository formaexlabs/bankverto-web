# Public content, schema and search journey review — 19 October 2026

Scope: source review of the eight public routes, anonymous production HTTP responses, homepage JSON-LD, public marketing CTAs and the pricing feature list. This is a focused contribution to the launch audit; it is not a complete browser, accessibility, legal or search-ranking certification. No product code or configuration changed in this review.

Applied uploaded `claude-seo` audit/content/schema/SXO guidance and `marketingskills` SEO-audit/copywriting guidance. Existing product positioning has a clear voice, so findings target factual defects and lost journeys rather than replacing the positioning. No traffic, ranking, E-E-A-T or SXO numeric score is claimed without the corresponding data/rendered investigation.

## Fix candidates

| Priority | Finding and evidence | Concrete correction |
| --- | --- | --- |
| High | Live `/refunds` summary says “When paid checkout opens”; its change-of-mind paragraph says “after paid checkout becomes available”. Live `/terms` says paid prices are “displayed for comparison” and describes checkout activation conditionally. Production `/pricing` now exposes available paid plans and purchase buttons. Source: `app/refunds/page.tsx`, `app/terms/page.tsx`. | Describe present subscriptions, cancellation and unused-purchase eligibility directly. Preserve existing policy scope and dates/version handling. |
| Medium | Public purchase login loses its intended destination. `app/pricing/PricingCheckout.tsx` sends unauthenticated purchasers to `/login?next=/pricing`; `lib/navigation.ts` explicitly accepts only protected application paths or `/support`, so `/pricing` is discarded and becomes `/workspaces`. | Use the already supported Personal `/billing/upgrade` or CA `/ca/billing/upgrade` destination with validated workspace context, preserving family/interval when possible. Do not loosen return-path validation indiscriminately. |
| Medium | CA marketing intent is lost: homepage “Set up your practice” links plain `/signup`, while the signup introduction specifically says it creates a Personal Finance workspace. The public CA Free “Start free” link also goes to plain `/signup`. | Link CA CTAs through `/signup?next=/workspaces/new` (an already permitted application return path), and explain on signup that the account can create a practice after verification. |
| Medium | Pricing says page packs are subject to “posted expiry terms”, but public Terms/Refunds do not post an expiry duration. Latest purchase-credit webhook SQL omits `expires_at`; the schema fixture shows a nullable field with no default. | Confirm deployed credit behavior, then state the actual expiry rule. Do not invent an expiry period or promise indefinite validity from fixtures alone. |
| Low | `visible` pricing filter does not require `p.active`; inactive plans can remain visible without a purchase button or explicit unavailable label. Query selects active status but does not filter it. | Show active plans, retain the current subscriber's plan where needed, or clearly identify unavailable plans. Inactive packs similarly remain visible with disabled buttons. |
| Low | Useful material differences remain vague: Personal Free “basic budgets” actually has three active budgets; Money Assistant ranges are 90 days (Free), two years (Plus), ten years (Pro), confirmed by `app/api/budgets/route.ts` and `app/api/assistant/route.ts`. | State these limits clearly in the existing plan bullets/comparison, using current deployed entitlements as the authority. Existing 1/3/6 financial-account limits are now correctly listed in the working tree. |
| Low | Pricing metadata says “Paid checkout is available only when enabled”; the runtime unavailable notice says checkout “has not opened”, even though the same condition can represent a later outage. | Use stable descriptive metadata, and describe an unavailable checkout as temporarily unavailable rather than prelaunch. |

Invoice matching is intentionally a free manual pilot for CA managers. The working-tree Free-plan bullet accurately states manual register and exact one-to-one matching. Do not add an entitlement gate. Scheduled exports have implementation and are not classified as an unbuilt promise. No QuickBooks/Xero, invitation management, invented uptime or universal-format promise was found in the inspected public marketing copy.

## Verified public routes

Anonymous production fetches returned HTTP 200 for every route below. Each had one H1, its own title and description, and a canonical matching the production host/path. The homepage canonical normalizes the trailing slash. No empty, `#`-only or `javascript:void(0)` anchor targets appeared in these responses.

| Route | Result |
| --- | --- |
| `/` | Current statement-review positioning; supported inputs and extraction limitations are explicit; illustrative transactions labelled sample data. |
| `/pricing` | Personal Free/Plus/Pro cards rendered in HTTP response; monthly prices ₹0/₹199/₹349; Free 2 uploads and 50 pages; paid availability buttons present. CA/annual toggle behavior requires root's Chrome verification. |
| `/terms` | Current retention and review limitations stated; stale prelaunch payment wording reproduced. |
| `/privacy` | Detailed processing, source deletion, AI and privacy-request explanations; legal applicability requires the separate legal review. |
| `/refunds` | Cancellation, payment-pending and public-contact paths present; stale prelaunch wording reproduced. |
| `/cookies` | Necessary storage, provider checkout storage and browser controls documented. |
| `/support` | Anonymous users have public contact and sign-in paths; no sign-in required to find contact details. |
| `/contact` | Billing/privacy/complaint anchors and public email paths present. Supplier disclosures depend on configured values; this audit does not certify their legal sufficiency. |

## Schema and metadata

- Production homepage returns server-rendered JSON-LD with `WebSite` and `SoftwareApplication`, `https://schema.org`, absolute IDs/URLs, application category `FinanceApplication`, free access and factual feature labels.
- No fabricated reviews, aggregate ratings, offers or prices are present. No schema parsing defect found. Rich-result eligibility was not tested and is not promised.
- Source sitemap enumerates exactly the eight public routes. No fabricated `lastModified` values. Shared public metadata supplies consistent social-image dimensions and distinct canonical URLs.
- Private-route noindex/cache handling exists in `proxy.ts`; authentication route protections and crawler behavior belong to the broader audit.
- `node tests/seo-footer-contract.cjs` passed against the working tree during this review.

## Remaining evidence

Root controls Chrome. This review did not automate Chrome, make payments, create users, send emails, change consent or submit customer data. Browser-rendered mobile geometry, interactive CA and annual pricing, completed signup/purchase journeys, Core Web Vitals, Search Console indexation and current search-result intent remain outside this evidence. Public page fetches are snapshots; source changes require release and production retesting before being reported fixed.
