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
