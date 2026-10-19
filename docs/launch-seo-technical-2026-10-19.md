# Technical SEO verification — 19 October 2026

Target: https://bankverto.vercel.app. Read-only checks against public production HTTP responses and the current source. Browser walkthroughs are owned by the main agent. No settings changed and no ranking/CWV score inferred.

## Post-release verification — 12:25–12:28 UTC

Requested release reference: `89897f240e73e4a8a96db6f5258f7e35564ad2db`, supplied by the release owner. Public HTTP responses do not expose a Git SHA, so the release mapping is supplied context; changed public assets and behavior were independently checked at the production alias.

**All eight public pages passed again:** `/`, `/pricing`, `/terms`, `/privacy`, `/refunds`, `/cookies`, `/support`, `/contact` returned HTTP 200 without redirects, with a single H1, unique title/description, corresponding self canonical, and no anonymous HTML/header noindex. The pricing description now names monthly/annual pricing, allowances and included features. Homepage primary copy and one JSON-LD script remain server-rendered. `robots.txt` and the eight-entry XML sitemap remain valid HTTP 200, with unchanged intentional private-path crawl exclusions. `/opengraph-image` remains HTTP 200, PNG, 46,062 bytes. Previously observed security headers remain present.

| Homepage measurement | Before | After | Change |
| --- | ---: | ---: | ---: |
| Modern referenced JS body bytes (excluding nomodule) | 881,808 | 499,332 | −382,476 (−43.4%) |
| All referenced JS body bytes (including nomodule) | 994,402 | 611,926 | −382,476 (−38.5%) |
| External script URLs | 14 | 11 | −3 |
| Referenced CSS body bytes | 228,794 | 226,274 | −2,520 (−1.1%) |
| External stylesheet URLs | 4 | 3 | −1 |
| Homepage HTML body bytes | 29,751 | 25,620 | −4,131 |

Method: collect unique external `<script src>` and stylesheet URLs from anonymous homepage HTML; fetch those exact assets and sum response-body bytes. Post-release fetches explicitly used `Accept-Encoding: identity`, and all responses had no Content-Encoding. Baseline response bodies were likewise read without compression. These are comparable uncompressed body-byte totals, **not browser transfer bytes, execution cost, a full network waterfall or CWV**. The legacy `nomodule` body is unchanged at 112,594 bytes and is normally skipped by modern browsers. Dynamic modules fetched only after hydration, clicks, prefetch or private navigation are outside this count.

Every post-release referenced asset returned HTTP 200 and `public,max-age=31536000,immutable`. No referenced JS body contained the previously present Supabase / GoTrue or GSAP / ScrollTrigger tokens. Together with the source changes (dynamic `AppNav`; no homepage GSAP import), this confirms removal of those dependencies from the initial HTML-referenced bundles. It is not proof that no later page action ever loads them. Public CSS remains approximately 226 KB; global workspace styles are still the main unresolved bundle opportunity from this review.

**Caching fix observed:** anonymous homepage and pricing now use `cache-control: public, max-age=0, must-revalidate` rather than private/no-store. Initial homepage response was `x-vercel-cache: STALE`, age 23,603; the later response was STALE, age 72. Pricing initially showed `PRERENDER`, age 0, then STALE, age 73. A third request to each page returned `x-vercel-cache: HIT`, age 50, with the same correct metadata and HTTP 200. Reset ages followed by HIT responses confirm successful cache regeneration/serving after the stale reads. The anonymous catalog client configures a 60-second revalidation window. A revalidation window is not a strict guarantee that every response is under 60 seconds old: stale-while-revalidate can serve the prior copy. No catalog mutation was performed, so exact DB refresh timing, invalidation after an edit, and behavior during a database outage are not proven by these headers. `/support` appropriately remains private/no-store because its form is user-aware. Authenticated cache isolation is outside this anonymous check.

No critical technical SEO regression was observed in these public checks. Browser rendering, accessibility, user interaction and real-user CWV still require their own evidence.

## Baseline public SEO checks

| URL | HTTP | Title / H1 / description / self canonical |
| --- | --- | --- |
| `/` | 200 | Present; one H1; unique title and description |
| `/pricing` | 200 | Present; one H1; unique title and description |
| `/terms` | 200 | Present; one H1; unique title and description |
| `/privacy` | 200 | Present; one H1; unique title and description |
| `/refunds` | 200 | Present; one H1; unique title and description |
| `/cookies` | 200 | Present; one H1; unique title and description |
| `/support` | 200 | Present; one H1; unique title and description |
| `/contact` | 200 | Present; one H1; unique title and description |

All eight sitemap URLs were fetched successfully. None had a `noindex` directive in the anonymous HTML. Each canonical points to its corresponding production URL. Homepage title: “Bank Statement Converter & Transaction Review | Bankverto”.

- `robots.txt`: HTTP 200, valid plain text, references the working production sitemap. Public content allowed; private/product/auth prefixes excluded from crawling. Actual protection is implemented separately in `proxy.ts` and layouts. Private routes were not crawled as part of SEO testing.
- `sitemap.xml`: HTTP 200, valid XML with the eight public routes above; no private, redirected or noindexed URLs included. No fabricated modification dates. `priority` / `changefreq` can be removed as housekeeping; they are not a launch issue.
- Homepage primary content, headings, links and WebSite / SoftwareApplication JSON-LD are in the server response. Next streams content through hidden suspense containers; this is not evidence of CSR-only content. JavaScript-disabled visibility and post-hydration parity were not tested by this worker.
- `/opengraph-image`: HTTP 200, 46,062 bytes. Public page canonical and social metadata use the production origin.
- Observed headers include HSTS (`max-age=31536000; includeSubDomains`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and CSP restrictions on base URI, objects and framing. This does not establish a complete XSS/content CSP audit.
- HTML response sizes for public pages ranged from approximately 24 KB to 49 KB; homepage approximately 30 KB. No oversized-HTML crawl concern observed.

## Baseline performance findings (superseded where noted below)

1. **Public catalog pages bypass shared caching.** Anonymous `/` and `/pricing` return `private, no-cache, no-store, max-age=0, must-revalidate`. `app/page.tsx` and `app/pricing/page.tsx` call the cookie-bound `lib/supabase/server.ts` client; that helper reads `cookies()`. Every visitor therefore renders the public catalog dynamically. This increases frontend and database work during bursts even when the displayed plan data is identical. Use a dedicated anonymous read-only catalog fetch with a short, explicit revalidation window after confirming the catalog policy; keep authenticated clients and responses uncached. Include a catalog-change invalidation or bounded staleness policy so purchase terms stay current. `/support` is also dynamic, but its user-aware form makes that expected.
2. **All product/workspace styles load on public routes.** `app/layout.tsx` globally imports marketing/auth styles together with CA workflow, statement, workspace, review, and many responsive override sheets (approximately 200 KB source CSS). Moving scoped styles to corresponding nested layouts/components may reduce public render-blocking CSS and decrease cascade conflicts. Measured production response bodies are **228,794 bytes of CSS in four stylesheets**, including shared chunks of 101,200 and 107,183 bytes. Source size and decoded response-body size are not compressed transfer size or proof of poor CWV. Verify visual parity before changing cascade/import order.
3. **Public-page JavaScript includes authenticated-shell dependencies.** The homepage references 14 external JavaScript files totalling **994,402 decoded bytes**, including a 112,594-byte `nomodule` legacy polyfill that modern browsers normally skip (approximately **881,808 bytes** excluding it). `PersistentShell` statically imports `AppNav` and its browser Supabase client even on public pages; `HomeExperience` imports GSAP. The 255,103-byte `3943vlxu56o_n.js` response contains Supabase/GoTrue runtime; the 129,432-byte `2a6jb4a_pcoqr.js` response contains GSAP/ScrollTrigger. Consider dynamic isolation of authenticated navigation and an explicitly measured public animation bundle. All inspected JS/CSS chunks correctly use `public,max-age=31536000,immutable`. These are asset-body totals, not a browser network waterfall; loading, execution and CWV remain unmeasured.

## Agent discovery / access

- A single wildcard robots group permits public search content and blocks private route prefixes. There is no vendor-specific training policy. Do not change that policy merely to optimize an audit result.
- `/llms.txt` returns a real 404. This is an optional discovery enhancement, not a search-indexing or launch defect. If added, summarize only public product information and link the public pages; never publish private routes, record URLs, secrets or speculative capabilities.
- No claim is made that a specific consumer agent reads llms.txt or that adding it improves rankings.

## Domain migration checklist

When the .com domain is ready, change the single `PUBLIC_SITE_ORIGIN` source, verify canonical/social URLs/JSON-LD/robots sitemap, and redirect the old public host directly to the equivalent .com route. Update Auth redirect allowlists, application URLs and payment/webhook URLs as separate integration work. Recheck that private session responses retain no-store/noindex and never share user data through cache.

## Unmeasured / pending

CrUX field percentiles, Lighthouse lab performance, INP/LCP/CLS, GSC indexation, organic traffic, backlinks, rendered accessibility tree, mobile visual parity, WAF treatment of verified agents, and authenticated feature flows were not measured by this read-only technical worker. No overall SEO, performance or agent-readiness score is assigned. Public HTTP checks cannot verify every application feature or establish launch readiness by themselves.

Skills read from the user archive: `seo-audit`, `seo-technical`, `seo-sitemap`, and `seo-agentic`. No separate `seo-performance/SKILL.md` exists in the uploaded archive at that path.
