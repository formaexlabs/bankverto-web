# Source-confirmation recovery release — 4 November 2026 (IST)

Operator-authorized companion to processing PR #140 / version 0.13.0. New
controls confirm printed numeric date order or a missing statement currency;
they do not accept transaction rows, money or balances from the browser.

- Existing authentication, workspace/CA-role/uploader checks, recovery expiry,
  rate limits and dispatch-token checks remain. Interpretation fields are sent
  only to the authenticated processing submit route, never queue messages.
- New fields require the worker's source-confirmation capability before quota
  consumption/dispatch. Old workers return a saved-state-safe availability error.
- The worker encrypts inputs in the existing job/workspace-bound envelope,
  validates closed enums, rejects source contradictions/precision violations and
  saves confirmation provenance after successful verification. No SQL migration.
- Retired layout-provider failures can reuse one final bounded attempt on the local
  reader, including exhausted old jobs. The new worker capability is required first.
- Unresolvable financial proof uses existing private format support instead of
  repeated ineffective extraction. Existing partial-date completion remains.

Local typecheck and processing dispatch/readiness/terminal-render/confirmation
contracts passed. Complete repository CI/build is required before merge. Deploy
backend capability first; keep the previous backend/web deployments for rollback.
No customer statement content is used for release smoke tests. Actual unseen-bank
accuracy remains unmeasured and is not represented by the synthetic regressions.
