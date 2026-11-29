# Live authenticated release acceptance — PR #282

Release: 86d86cd9c1e6. The production build is READY and the 54 synthetic browser and 25 production HTTP checks passed. None of these results constitutes live signed-in E2E acceptance. This document and the local runner are QA-only; they do not modify production routes or credentials.

## Prerequisites

An eligible authorized operator, a dedicated test account and synthetic records only. Use the existing production environment without creating a Supabase branch. No real customer data, password sharing, session export, payment capture, destructive action or privilege elevation. Confirm that test processing/export allowances are available before any action that consumes them. Skip and record any unapproved cost or mutation.

## Read-only route smoke runner

From a local checkout of this QA branch, with Node.js and Playwright installed locally, run `node scripts/qa/live-readonly-acceptance.mjs`. Install Playwright and its Chromium browser locally if needed (e.g. in an isolated checkout: `npm install --no-save --package-lock=false playwright`, then `npx playwright install chromium`). Use the browser window for manual sign-in. The runner requires interactive input, refuses CI/Vercel, uses a disposable browser context and does not save cookies or credentials. Automated checks block non-read HTTP requests and service workers; this can prevent a legitimate token refresh, so treat session-expiry or blocked-request-related failures as requiring manual confirmation. It does not click mutation controls. It checks 27 routes at 390, 768 and 1440 pixels (81 scenarios), basic keyboard focus, page overflow, CA navigation-link scope and observed runtime errors. The added routes cover upload, planning, subscriptions, reports, upgrades, client statements, account mapping, saved rules and activity history. CA requires an existing manager membership; if several practices exist, select the intended synthetic practice explicitly. The scope check verifies the navigation link, not database isolation. A gated report can pass its route smoke check without its paid report functionality being exercised. It records only route patterns, widths and booleans in a local JSON report. Delete or rename an existing report before rerunning. No screenshots or response bodies are collected. Run this on the exact deployed candidate; confirm the release in Vercel first. The runner does not verify individual actions or prove accessibility conformance.

## Manual functional acceptance (all pending)

| ID | Workflow | Expected evidence |
|---|---|---|
| E01 | Personal overview and navigation | Correct overview and active nav; account, statement and transaction links resolve; no misleading zero on failed fetch. |
| E02 | CA overview and practice switching | Only authorized synthetic practices appear; select two permitted test practices, confirm scope and records change correctly; read-only role cannot see manager actions. If second practice unavailable mark blocked. |
| E03 | Upload and processing | With operator approval and available allowance, upload one small synthetic statement with known rows; confirm file selection, correct scope, queue/processing status, completion and exact row count. Do not retry automatically or use real statements. |
| E04 | Descriptions/categories | Compare the synthetic source and resulting debit/credit, date, amount, narration, normalized description and category; unknowns stay unknown; source preserved. |
| E05 | Analytics/reports | Select the test account, period and currency; verify inflow, outflow and net totals against the fixture; confirm date/currency filters and no cross-account mixing. |
| E06 | CA reconciliation/invoices | Use authorized synthetic records; inspect matching evidence, expected amount/currency/client and manual decision controls. Mutations require operator approval; verify recorded status and audit trail if performed. |
| E07 | Exports | Export only synthetic rows in an allowed format; compare count, currency, precision, amounts and dates with fixture; verify download and plan restrictions. Do not enable or purchase extra capacity. |
| E08 | Settings/billing | Verify current scope, usage, plan and history; verify role gating. No actual checkout, payment, cancellation, password change or deletion is required for read-only acceptance; leave those actions explicitly unverified. |
| E09 | Responsive visual inspection | Inspect every authorized page at mobile, tablet and desktop widths, including expanded filters, keyboard navigation, long text, dialogs and reduced motion. Record actual visual observations separately from automated overflow checks. |

Use one known synthetic statement and a written expected ledger. Record pass/fail/blocked/not-run, release SHA, viewport, test ID and redacted observations. Never report a skipped or synthetic-only test as live passed. If a serious regression appears, stop further mutations and notify the release operator with redacted evidence. The release operator determines rollback against the previous known-good deployment. No deployment or rollback is initiated by this runner.
