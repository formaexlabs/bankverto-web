# Native export checks — limited beta decision, 22 October 2026

The owner accepted the recommendation to defer native Excel acceptance and keep Tally XML experimental for limited beta. These are accepted deferrals, not passed tests or a full launch-readiness sign-off. Other release gates remain unchanged.

| Check | Status | Release boundary |
| --- | --- | --- |
| Native Excel repair prompt | Deferred; unverified | Existing supplied XLSX integrity/data reconciliation evidence remains accepted. Native Microsoft Excel opening without a corruption/content-repair prompt has not been observed. Excel export remains available for beta. |
| TallyPrime first import | Pending; unverified | Tally XML remains experimental, for disposable-company testing with synthetic data. Do not claim verified production-book compatibility. |
| TallyPrime identical re-import | Pending; unverified | Do not claim duplicate prevention or safe repeat imports. Inspect both import counts and actual Day Book before promoting the feature. |

Native computer control failed before reaching the apps with `failed to launch codex app-server: program not found`, including after connection resets. No test was executed or company modified through this connection. This is an automation-environment failure, not evidence of a Bankverto export defect.

## Resume only the deferred native observations

- Excel: open the downloaded Bankverto XLSX in Microsoft Excel and record whether a content-repair/corruption prompt appears. Protected View alone is not a repair failure. Confirm expected data is visible.
- TallyPrime: use a disposable test company, correct test ledgers and synthetic data. For the existing two-voucher acceptance pack, expect Payment INR 100.25, Receipt INR 250.00 and bank net movement +INR 149.75. Record version, Created/Altered/Ignored/Errors/Exceptions and inspect dates, ledger sides, split allocations and narrations.
- Import the exact same XML a second time into that disposable company; record the same counts and actual voucher total. Two further vouchers means duplicate prevention is not established and must be resolved before repeat imports are presented as safe.
- Do not repeat completed offline archive/XML, arithmetic, upload or payment acceptance merely to revisit these native observations. Routine deployment checks are separate from native acceptance.

See `tally-xml-import-acceptance.md` for the broader compatibility gate and `pre-domain-launch-acceptance-2026-10-21.md` for retained evidence. This decision does not certify unrelated payment, operational, security or domain gates.


## Monitored pilot operating plan — 22 October 2026

Preparation is complete; participant onboarding and future monitoring are not yet executed. Start with up to three known CA testers on Free allowances, one consented statement per tester. No recipients have been selected or contacted. This is a proposed cohort size, not an enforced access limit.

### Baseline observed in signed-in production

- Frontend production Ready at main 6bb41e4 (PR 149); displayed six-hour overview error rate 0%. Current frontend request-log window showed 0 warning/error/fatal entries. These short windows do not establish long-term reliability.
- Admin: 16 documents, 14 completed, 2 failed, 0 active jobs, 356 transactions; support inbox 0 active, 1 closed. Historical failures are not newly reproduced defects.
- Application-event retention cleanup healthy, last successful run 22 October at 08:47 IST; provider-wide retention remains separate.
- Billing diagnostics reports Activated, all readiness checks Ready, 10/10 paid plans and 5/5 PAYG packs active. Configuration readiness does not prove refund, renewal, terminal cancellation or CA/PAYG lifecycle acceptance.
- Hosting account still displays Hobby. Commercial hosting permission and the factual operator/provider records in the existing checklist remain unresolved; do not describe this as paid/public launch approval. Domain work remains deferred.

### Review each tester's first real workflow

Record only private document/job references, source format/pages, timestamps, terminal state, expected versus actual row count, financial reconciliation, export result, device and blocker. Keep originals, narrations, account details and payment identifiers out of source/issues. Tester retains their own original and reviews ambiguous names/categories. Never request passwords or bank credentials.

After the first upload, inspect processing progress and its terminal result, check dates/direction/amounts/balances against the tester's own source, then check CSV/XLSX delivery. Log failures once and investigate the affected workflow; retain previous passing evidence and avoid blanket reruns. Excel native opening remains deferred. Tally remains experimental, synthetic data in disposable companies only.

Check Admin active jobs/failures and support, plus both production runtime log views during the pilot. No scheduled monitor is created by this document. Review any actual payment incident without initiating a charge/refund or changing entitlements merely to manufacture a pass.

### Stop conditions and expansion

Pause onboarding for cross-tenant exposure, a financial-value mismatch, missing transactions, duplicate writes/charges, payment-entitlement mismatch, unrecoverable processing or repeated export failures. Preserve private evidence, investigate the specific cause, verify the fix against that case, and resume only after resolution.

Expand beyond the initial cohort only after each initial tester completes upload, source review and export with no unresolved blocker. This pilot does not establish universal bank accuracy or throughput at tax-season scale. Missing provider/legal facts, hosting permission and payment lifecycle evidence remain explicit gates for broader commercial launch.
