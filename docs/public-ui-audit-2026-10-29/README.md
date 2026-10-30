# Public and synthetic workspace UI audit

**Draft: browser acceptance is blocked. Do not merge or publish this branch yet.**

This work follows production PR #178 (mobile transaction cards), which is out of
scope here. No TransactionTable markup or mobile-ledger.css declaration changed.
The source checkpoints below make the independent stages reproducible.

| Stage | Source tree |
| --- | --- |
| Production baseline tree | `800295641b5e18b948b20b949adc232f5718fb24` (merged `56abd909`) |
| Functional UI fixes | `8638d1df986c74aaaae49043620d78811ea30b08` |
| Legacy layers and eight redundant declarations removed | `cfea700cac349667df5ae4b408770ae91d65dbd0` |
| Canonical width migration | Current branch; visual acceptance pending |

## Changes

- An explicit auth-route allow-list suppresses the global marketing footer on
  login, signup, forgot-password and reset-password. Signup confirmation remains
  on the signup route and gets the same treatment.
- Auth legal links are shared in-card. Signup's consent text already links Terms
  and Privacy, so its bottom row contains Cookies only; confirmation restores all
  three links. Recovery cards now have their own minimal legal row.
- Public footer groups and the statement callout use existing public destinations.
  The desktop/mobile copies remain CSS-switched with display:none for the hidden
  copy; navigation labels are now unique. Protected workspace footers retain their
  scoped Help destinations.
- 404 metadata explicitly sets `Page not found | Bankverto` and noindex. Actual
  Next production-server checks confirm HTTP 404, the title and robots metadata.
- Logo, account tabs, standalone recovery and Help links have >=44px target rules.
  Signup consent rows retain their >=44px label targets, with >=24px inline legal
  links. The visual checkbox remains compact.
- The password toggle keeps its changing Show/Hide accessible name and drops the
  redundant aria-pressed state. Authentication handlers are unchanged.
- Pricing's verified-checkout destination uses router.replace plus refresh.
  Payment creation/verification, payloads, pricing and value formatting are unchanged.
- Body overflow clipping is removed. Component overflow must be tested at source.

## What differed from the supplied audit

- ESLint baseline is **0 errors / 0 warnings**, including the state-in-effect rule.
  No loaders, fetching semantics or auth/session logic were rewritten to chase
  the stale count of 27 warnings. No rule severity was reduced.
- SourceReview already uses next/image with explicit 1800x1200 dimensions and
  responsive styles. No raw img elements remain there; no change was needed.
- Settings and CreateWorkspace already use the router. Pricing had the remaining
  navigation from the three named examples. Auth cookie transitions and downloads
  retain full navigation; CA settings also retains its documented context-reset
  navigation after a rename/deletion, outside those three examples.
- Next automatically supplies noindex for 404 responses; the missing title was
  confirmed. Explicit robots metadata now records the intent in the component.
- The login resend button is still present in this checkout. It was deliberately
  left alone because the prompt puts that work out of scope.
- There are 25 global stylesheet imports and **83** important declarations at the
  baseline, rather than the older report's 24 files / 77 declarations.

## CSS stages and width mapping

[Before inventory](css-conflicts.md) and [css-before.json](css-before.json) list
all eight requested selector families, declarations, source lines and conditions.
[129 repeated selector/property groups](css-conflict-details.md) show the differing
values and their exact conditions; intentional variants are labelled as potential conflicts.
[After inventory](css-conflicts-after.md) and [css-after.json](css-after.json)
record the current result.

The entry stylesheet establishes base, legacy, components, layout, routes and
overrides. Existing global files and CSS modules remain together in legacy,
retaining specificity/source order; this intentionally avoids a wholesale
specificity inversion between families. Mobile-ledger is still the last imported
legacy sheet. Semantic separation of individual families is not claimed complete.

Eight old important declarations have later winners with the exact same selector,
property and media condition. [deleted-rules.json](deleted-rules.json) records each
old location. They cover redundant phone-card sizing/padding/borders/alignment,
reduced-motion declarations and an earlier identity-ledger cell padding. Total
important count falls **83 → 75**. This is a source-level proof; the requested
computed-style confirmation is still pending and must not be inferred from it.

The maximum-width tokens are **480 / 660 / 920 / 1180px**. Complementary minimum
queries retain their +1px boundary. Height and reduced-motion queries are unchanged.
[breakpoint-mapping.md](breakpoint-mapping.md) summarizes thresholds;
[breakpoint-mapping.json](breakpoint-mapping.json) lists **47 changed query groups (46 CSS groups plus navigation) / 238
selectors**, including the navigation resize query, with every old/new value and
18 intermediate test widths. These changes are proposed, not visually accepted.

Acceptance target: zero geometry/typography drift for the layer-only stage;
image tolerance <=0.1% for rasterization, after reviewing intentional functional
changes. Breakpoint moves require separate before/after review at every listed
intermediate width. No image-diff result is claimed yet.

## Test infrastructure and completed checks

The standalone fixture compiles the real public and signed-in page components,
PersistentShell/navigation and CA gate. Supabase, headers and browser fetch are
replaced only at test boundaries. All records, accounts, plans and statements are
synthetic; unknown external fetches are rejected. CSS modules preserve :global
selectors and the mock router/search objects retain stable identities.

The Playwright runner covers 16 public routes (including 404) and 11 signed-in
fixtures at 320/390/768/1280px. It records screenshots and asserts one visible h1,
named form controls, no uncontained overflow, no application console errors, and
24px auth targets with 44px advisories. Checkbox targets use their associated
label bounds. All GitHub workflow triggers are manual-only; the visual job additionally requires
the run_visuals input. This respects the owner billing constraint. The visual job detects an existing Chromium/Chrome executable;
it never runs playwright install. Paid CI was not triggered.

The production Next server was also started locally with placeholder credentials
and a test-only external-fetch boundary. [public-http-smoke.json](public-http-smoke.json)
records all **16** routes: one SSR h1 each, HTTP 200 or the expected 404, the correct
404 title/noindex, and no auth marketing callouts. These are actual server-rendered
responses; they do not verify browser hydration or visual layout.

See [test-output.txt](test-output.txt) and [test-results.json](test-results.json)
for the local release checks. Node 24.22.1 is available in this pass; CI still
uses Node 22. The first build encountered an old generated-cache format error.
Preserving that cache and doing a fresh build resolved it. CSP verification must
use the same placeholder URL as the compiled build; no security assertion was
relaxed. Lint remains zero errors / warnings.

## Proxy investigation

[proxy-cost.json](proxy-cost.json) is an **offline microbenchmark with an injected
8ms auth transport**, not a measurement of real Supabase or a real session. It
records 25 requests per route/state. Both states invoke getUser once per request;
the mock models zero transport calls without a session and one with a session.
Pure proxy medians were roughly 0.03–0.10ms; injecting 8ms produced roughly 8.2–8.3ms.
These numbers must not be presented as production latency or actual HTTP counts.

The current proxy explicitly makes every HTML response private/no-store because
its CSP nonce cannot be reused by a CDN, independently of user presence. Merely
skipping getUser would not make marketing pages cacheable. Any future optimization
must preserve cookie refresh, CSP/nonce replacement, CSRF checks and protected-page
access. Public support/policies also use identity. A safe follow-up needs real
transport timing and a separate security review of any public-route allow-list;
cacheability would additionally require a CSP strategy change. **proxy.ts is unchanged.**

## Browser blocker and remaining work

Earlier connected-Chrome observations at 390px are retained under preliminary/.
They are not accepted results: some fonts were still loading and one initial
heading read was unsettled. They do not establish the full route/width matrix.
The current Chrome connection times out. An isolated Chromium browser can open
websites but reaches Vercel authentication for the protected synthetic preview.

Automatic approval review rejected creating/reusing a preview share link because
staging deployment authorization did not explicitly authorize granting anyone with
that URL access. A local-file alternative was also rejected by browser URL policy.
No access control was weakened and neither rejection was worked around.

Remaining after explicit preview-access approval: the complete Chromium matrix,
auth confirmation/toggle/menu interactions, before/after screenshots, zero-diff
layer verification, intermediate-width comparisons and fixes for any offenders.
Real iOS Safari, Android Chrome, screen-reader software, actual customer data and
live signed-in Supabase latency are unverified. No production release is authorized
by these incomplete visual results.

## Reproduction

- Existing browser only: set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, then run
  `node scripts/testing/capture-ui-audit.cjs before` and
  `npm run test:visual-ui`.
- `node scripts/testing/package-ui-audit.cjs` packages protected synthetic preview
  files locally. It does not deploy, publish or create a share link.
- `node scripts/testing/css-cascade-report.cjs after` regenerates the after report.
- `node scripts/testing/public-http-smoke.cjs` runs after a production build with
  matching placeholder env; its child server blocks external fetches.

The visual job fetches full history so tree-based source snapshots are reachable.
It freezes Date for reproducible captures, stores computed samples for all eight
selector families, and compares functional/layers with Sharp (0.1% image threshold,
8-level channel tolerance; exact computed samples). Set UI_AUDIT_INTERMEDIATE=1
(or the manual job input) to include every intermediate breakpoint width.
The comparator self-test checks an identical pair and rejects a changed pair;
this is a test of the comparison tool, not evidence of a real visual pass.

Protected staging preview for the outstanding browser check: `dpl_kTn2wqPZP2eXH6nEydJKjcAcJ6DB`, https://bankverto-6l8lwzc01-formaexlabs-projects.vercel.app (READY). No share link has been created.

A publishing review also rejected an intermediate workflow update that retained
the old automatic push/PR triggers. The final workflow removes those triggers;
no recurring CI run is added. The visual job is opt-in on a manual dispatch.
Staged visual comparisons require retaining their source commits in history;
use a merge commit to keep the recorded source trees reachable.
