# Bankverto verification — 9 October 2026

## Verified results and their scope

| Area | Evidence | Remaining work |
| --- | --- | --- |
| Financial extraction | One original seven-page text-layer statement: 129/129 independently extracted date/amount/direction/currency/balance rows match in order; all balance links and opening/closing balances reconcile. Saved production rows have zero differences. | A wider independently labelled difficult real-statement corpus remains required. This is not universal bank or scan certification. |
| Exports | Live signed-in Free workspace CSV and XLSX downloads each contain all 129 records and match independent financial values exactly. Live JSON request correctly returns the plan restriction. | Paid export workflows and complete accounting integrations still require live paid-role sessions. |
| Workspace isolation | Live authenticated outsider role sees zero documents, transactions, workspace memberships and CA clients. Read-only assertions ran in a rolled-back transaction. Local suite includes 284 database checks with cross-role, client and workspace isolation. | Full signed-in owner/admin/staff/client cross-practice browser matrix remains open. |
| Quota/deletion/recovery | All 15 web suites pass, covering quota retention, repeat-processing accounting, lifecycle deletion, exports, request boundaries, processing status and recovery. The all-user monthly reset audit event exists; original records and purchased credits were retained. | Real user statements were not deleted. Disposable live upload/delete/retry concurrency verification remains open. |
| Responsive layout | Shared final CSS now retains 44px touch targets and 16px inputs on coarse-pointer tablets; narrow non-ledger phone cards stack labels and controls at 420px. Desktop landing, overview, statement review, settings and transactions were inspected. | The available browser API has no viewport resize/emulation. Every-page phone/tablet rendered sign-off remains open; CSS review is not device verification. |
| OCR deployment | Processing production returned HTTP 200; version 0.12.13, OpenDataLoader 2.5.11, Tesseract 0.3.13, required AI enrichment configured. Latest deployment READY, build completed in about 43 seconds. | Three real-source page derivatives at each of 200/300 DPI remain safely rejected. Header/time/serial improvements do not complete scan accuracy. |
| Billing | Local billing/plan suites pass; inactive paid catalog rows have no provider plan IDs. | Live server key ID, key secret and webhook secret are absent. No live subscription/PAYG purchase, renewal or refund has been tested. |

## Plan limits and implementation status

Limits were inspected in the production catalog. Annual variants carry the corresponding monthly plan's resource limits and feature inheritance. Catalog flags are not proof of implemented workflows.

| Plan | Uploads/month | Pages/month | Seats | Clients | Status / unresolved advertised features |
| --- | ---: | ---: | ---: | ---: | --- |
| Personal Free | 5 | 500 | — | — | Enabled; extraction/review, basic analytics/budgets, CSV/XLSX and basic assistant. |
| Personal Plus | 50 | 5,000 | — | — | Inactive; distinct priority scheduling is incomplete. |
| Personal Pro | 250 | 20,000 | — | — | Inactive; scheduled exports and distinct advanced Personal rules remain incomplete. |
| CA Free | 5 | 500 | 1 | 5 | Enabled; owner-wide free CA allowance is separate from Personal. |
| CA Solo | No fixed upload cap | 2,000 | 1 | 25 | Inactive; rules, ledger mapping, JSON/Tally exports and audit are implemented in source; paid live acceptance remains open. |
| CA Practice | No fixed upload cap | 10,000 | 5 | 100 | Inactive; invoice matching, complete QuickBooks/Xero integrations and priority scheduling remain incomplete. |
| CA Firm | No fixed upload cap | 30,000 | 15 | No fixed client cap | Inactive; firm automation, external webhooks, scheduled exports and full accounting integrations remain incomplete. |
| CA Enterprise | Custom | Custom | Custom | Custom | Unprovisioned; SSO, dedicated processing, SLA and residency commitments remain incomplete. |

## Razorpay continuation

Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` securely in production Vercel settings, using the activated live Razorpay account. The existing public key alone cannot create server-side plans, subscriptions or orders. Synchronize and verify plan terms before activating only plans whose advertised workflows are ready. Annual terms need the same review.

Then run live subscription and PAYG acceptance: checkout signature verification; authoritative webhook activation; duplicate/replayed events; payment failure/cancel; allowance credit exactly once; cancellation/downgrade retention; and refunds. Credentials must not be pasted into chat. An actual payment needs the user's checkout confirmation; no charge was made during this review.

## Local validation

All 15 web test scripts pass, including 284 database checks. TypeScript and the production Next build pass. ESLint reports zero errors and the existing 33 warnings. The processing suite passes 528 tests with the OCR follow-up. These automated checks do not replace the outstanding live role/device/payment matrix.
