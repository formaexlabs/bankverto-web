# BankVerto workspace audit: Personal Finance and CA practice

**Date:** 2026-11-29
**Scope:** Core Personal Finance and CA practice workspaces, their highest-risk workflows, test contracts, and a narrow official-product benchmark.

## Outcome

The audited core workflows are substantially implemented and have unusually broad automated regression coverage. The workspace-specific acceptance suites, tenant/role boundary contracts, the repository’s full prebuild suite, TypeScript checks, and production compilation passed. I also fixed a specific accessibility semantics gap in the Personal Finance monthly cash-flow chart and added a regression assertion.

This is **not a blanket certification of competitor parity or production readiness**. The comparison identifies a major intentional product difference—no direct bank-feed connection—and the review did not complete logged-in manual journeys, live production data checks, cross-browser screenshot review, or real screen-reader testing. The supported conclusion is that the tested core workflows compile and pass their automated contracts, not that every interaction was validated in a production account.

## Implemented fix

In `app/(app)/analytics/AnalyticsView.tsx`, monthly cash-flow bars already carried a spoken label and were keyboard focusable, but their generic `div` had no meaningful accessibility role. I added `role="img"` so assistive technology can expose each labeled month as a graphic. `tests/premium-workspace-contract.cjs` now asserts the role, focusability, and label pattern together. This does not replace manual VoiceOver/NVDA testing.

## What was verified

The following focused suites passed:

- `npm run test:premium-frontend` — personal and CA workspace visual/interaction contracts, truthful failure states, mobile ledger disclosures, dashboards, reports, specialist screens, and responsive layouts.
- `npm run test:review-planning` — personal accounting/review/planning contracts and per-account analytics.
- `npm run test:request-boundaries` — authenticated API boundaries, CA role/workspace scopes, reconciliation audit behavior, API allowlists, financial formatting, and mobile ledger contracts.
- Additional CA contracts for reconciliation audit, document scope, client portal, role routes, and workspace upgrades.

The repository’s full `npm run build` completed successfully, including its full `prebuild` acceptance suite. After the accessibility change, the focused workspace suite, `npm run typecheck`, `npm run lint`, and a fresh `npx next build` also completed successfully. ESLint still reports nine non-fatal `react-hooks/set-state-in-effect` warnings (seven in workspace components and two elsewhere); it reports no errors.

The audited Personal Finance code includes account/date/currency filters, source-linked analytics drill-down, exact monthly data tables, budgets, planning, recurring activity and export routes. The CA practice code includes workspace-scoped client/document workflows, statement review, pagination-aware reconciliation, practice reports, role-gated operations, a client portal, audit-related actions, and Tally export flows. These statements are based on code inspection and automated contracts, not on a live authenticated user session.

## Competitor comparison and material differences

YNAB’s official feature page describes automatic transaction import, cross-device synchronization, goal tracking, and spending/net-worth reporting [1]. BankVerto’s Personal Finance page describes starting from uploaded statements [4], and its Terms state it does not connect to banks through the RBI Account Aggregator framework [5]. This is a clearly disclosed product boundary, not a bug that can be closed responsibly by changing UI code. As a result, BankVerto is **not feature-equivalent to bank-connected personal finance apps** for automatic feed import.

Monarch’s official reporting guide documents flexible report filters, chart-to-transaction drill-down, saved reports, and CSV export on web [2]. BankVerto has scope filters, transaction-level ranked spending drill-down and export paths in code; the test coverage supports those individual mechanisms, but this audit did not establish an end-to-end equivalence for saved/custom reports or every report interaction.

Intuit Accountant Suite’s official page describes client/team permissions, portfolio organization, shared client conversations and file sharing with an audit log, custom dashboards, and reconciliation/categorization automation. Some of those features are labeled beta or plan-gated, and the page is localized to Ireland [3]. BankVerto has distinct CA workspaces, role boundaries, a client portal, review/reconciliation workflows, reports and Tally exports. This review did not verify parity for firm-wide inbox, automation, portfolio analytics, or customizable team dashboards.

These are capability comparisons, not independent product-performance tests. The official benchmark URLs and observations are also captured in [the competitor benchmark notes](./workspace-competitor-benchmark.md).

## Remaining release evidence

No authenticated browser session or production test account was available in this audit run, so the following remain unverified: complete registration-to-workspace and payment journeys; mutations against live customer data; cross-browser visual behavior; keyboard-only completion of every workflow; real screen-reader output; and assistive-technology behavior of the revised chart. Automated AST/source contracts and compilation cannot establish those outcomes.

The full suite’s success does not close the disclosed bank-feed gap or establish parity with complete competitor product suites. Before making those claims, the product owner would need to define a target competitor set and an intentional scope for any regulated account-aggregation integration, then run live, authenticated browser and assistive-technology tests with non-production data.

## Release status

**Automated code/build status:** PASS for the tested branch and listed checks.
**Workspace parity status:** NOT ESTABLISHED; material differences remain.
**Overall production certification:** NEEDS WORK pending authenticated end-to-end and manual accessibility verification.
**Merge/deployment:** At the time of this audit, these changes had not yet been merged or deployed.

## References

[1]: https://www.ynab.com/features "YNAB features"
[2]: https://help.monarch.com/hc/en-us/articles/21846787088916-Using-Reports "Monarch Help: Using Reports"
[3]: https://quickbooks.intuit.com/ie/accountants/intuit-accountant-suite/ "Intuit Accountant Suite"
[4]: https://bankverto.com/personal-finance "BankVerto Personal Finance"
[5]: https://bankverto.com/terms "BankVerto Terms of service and software licence"
