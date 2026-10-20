# Bankverto code and frontend cleanup — 20 October 2026

## Released

- Web main: `c643beca275a582a3de3e1d858ed3c8e6fda0763`; production `dpl_BHDTeXiqpC2A5cPwHrqpBzkmHQ75`, READY, bankverto.vercel.app alias assigned.
- Processing main: `b25d29dd2cd3e01e231e3337d37506ed1182cd92`; production `dpl_6Ww2K6sXdBbgA3T3j8Wibutn7iWh`, READY.
- Public backend /health returned HTTP 200, version 0.12.40, validated-extraction-v36 and configured Cloudflare Workers AI.
- Changes: [web #142](https://github.com/formaexlabs/bankverto-web/pull/142), [web #143](https://github.com/formaexlabs/bankverto-web/pull/143), [web #144](https://github.com/formaexlabs/bankverto-web/pull/144), [processing #107](https://github.com/formaexlabs/bankverto-processing/pull/107).

## What changed

1. Removed the policy acceptance card and legal-record query from Settings. Added /policies for policy navigation and the signed-in user's current-version acceptance record. Read failures remain explicit and cannot masquerade as missing acceptance.
2. Moved security monitoring, AI benchmark controls and payment configuration from the Admin overview to owner-only /admin/diagnostics. Kept server owner checks and existing protected APIs.
3. Removed duplicate AppNav imports/render calls from 30 screens/components already covered by PersistentShell. The root navigation remains the single renderer.
4. Simplified source review: removed extractor/table-parser metadata and implementation details, retained source references, scan comparisons, financial/narration confidence and fields needing review.
5. Removed repeated contact/legal exposition from support forms and repeated policy links from plan introductions. Full policies stay on their dedicated routes; concise action-specific disclosures and purchase policy access remain.
6. Removed the stretched About accounts panel, balanced the account form into two desktop columns and one phone column, and aligned nested field edges.
7. Removed the duplicated first Settings divider in both workspaces, tightened support form spacing and removed nested empty-panel styling for sole-child empty states.
8. Moved the statement-deletion/quota explanation from Overview to Billing.
9. Removed three unused backend imports, deleted the unreferenced release marker still reporting 0.11.31, deduplicated two Docker test entries, and kept application/package versions synchronized at 0.12.40. Extraction, queue and financial algorithms did not change.
10. Removed obsolete Settings/Admin styles and added canonical metadata/sitemap coverage for the public policy directory.

## Review and verification scope

Both repository inventories were indexed: 648 web files and 180 processing files at the starting commits. 568 selected source, test and configuration files were loaded for cross-reference checks of route/component ownership, visible copy, shared styles, unused references and backend imports. Historical migrations and evidence were retained.

All 54 current page-route patterns are represented below. The browser pass used the existing owner session; public auth forms were inspected on the signed-out preview. A rendered denial, empty state or redirect is recorded as that state, not as successful end-to-end feature acceptance. This is not a claim that every possible state or every control was submitted.

- The normal frontend prebuild regression gates and production Next.js/TypeScript builds passed. These include consent/version checks, anonymous/owner boundaries, workspace isolation, billing/refund/checkout gates, deletion/retention behavior, exports, routing, rules and ledger workflows.
- Added rendered policy-page coverage for guests, current user/current policy revision filtering, recorded acceptance dates and unavailable records; updated placement contracts without relaxing consent or owner protection.
- Processing preview and production Docker verification passed: 622 offline synthetic checks, one warning. This is not a new full-corpus or sustained production-load acceptance run.
- Desktop route measurements at 1536px showed document width 1526px; no measured horizontal page overflow. Representative changed templates also fit 320px (document width 310px).
- Phone checks: Settings, Accounts, Admin, Diagnostics, Policies, CA Settings, Support, Pricing and CA Documents. Accounts also checked at 768px (document width 758px, two 320.4px columns).
- Final desktop account fields have equal 584.4px widths and matching column x positions. All five account controls measure 237px on the 320px phone layout.
- Mobile navigation opens/closes and preserves CA workspace IDs in navigation and Help links.
- Actual Admin → Diagnostics → Admin and Settings-footer → Policies navigation checked.
- Policy acceptance remained unchecked; its button returned isEnabled=false. No legal acceptance was submitted.
- Synthetic statement source evidence opened and closed. Visible evidence labels are Financial evidence and Narration evidence; obsolete extractor/table labels are absent.
- No TypeError, ReferenceError, hydration, unhandled or React-error messages appeared in the final captured console-log sample. This is a scoped observation, not proof that no error can ever occur.
- Browser navigation/control timeouts occurred intermittently. Failed batches were not counted; pages were revisited or verified from their recovered rendered state.
- Temporary viewport overrides were reset.

## Route matrix

| Route pattern | Browser result |
| --- | --- |
| `/` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/accounts` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/accounts/[id]` | Existing account opens with its empty activity state; no account data changed. |
| `/admin` | Owner activity and support overview renders; technical panels absent; Diagnostics link works. |
| `/admin/coverage` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/admin/diagnostics` | Owner monitoring, benchmark and payment panels render. Back-to-Admin link works; no benchmark/payment mutation started. |
| `/analytics` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/assistant` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/billing` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/billing/upgrade` | Personal plan comparison renders; no purchase started. |
| `/budgets` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/ca` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/ca/audit` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/ca/billing` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/ca/billing/upgrade` | CA plan comparison renders with selected workspace; no purchase started. |
| `/ca/clients` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/ca/documents` | Empty client-document state renders, with export/schedule entry points retained. |
| `/ca/documents/[id]` | Personal document under CA URL returns expected 404. Successful valid-CA detail acceptance remains open. |
| `/ca/invite/accept` | Missing-token request redirects to Workspaces. Valid invitation acceptance not performed. |
| `/ca/invites` | Legacy route redirects to Client documents. |
| `/ca/invoices` | Invoice register renders; no invoice submitted. |
| `/ca/ledger` | Mapping form and empty saved mappings render. |
| `/ca/portal` | Owner has no linked client record; expected denial shown. Successful client-portal acceptance remains open. |
| `/ca/reconciliation` | Empty queue and selection pane render. |
| `/ca/reports` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/ca/requests` | Legacy route redirects to Client documents. |
| `/ca/review` | Empty review queue renders. |
| `/ca/rules` | Rule editor and existing disabled synthetic rule render; no rule changed. |
| `/ca/settings` | Owner practice controls render; save disabled for unchanged name. No rename/deletion performed. |
| `/ca/support` | Scoped support form and request history render. No message sent. |
| `/ca/upload` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/contact` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/cookies` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/dashboard` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/forgot-password` | Recovery request form renders; no email requested. |
| `/login` | Owner redirects to Workspaces; signed-out preview form inspected. No login submitted. |
| `/merchant-memory` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/policies` | Public directory and signed-in current-policy acknowledgement render; checkbox unchecked, acceptance button disabled. Footer link works. |
| `/pricing` | Personal/CA and monthly/annual controls render; purchase policy links separated; no purchase started. |
| `/privacy` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/refunds` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/reports` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/reset-password` | Password form renders; no recovery credential or password changed. |
| `/settings` | Account/security/billing/support controls render; policy card absent. No password/session action submitted. |
| `/signup` | Owner redirects to Workspaces; signed-out preview form inspected, required consent boxes unchecked. No registration submitted. |
| `/statements` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/statements/[id]` | Synthetic completed statement opens with seven rows; source evidence opens/closes with confidence and review fields. |
| `/subscriptions` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/support` | Signed-in support form and existing request render; public support page inspected in signed-out preview. No message sent. |
| `/terms` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/transactions` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/upload` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/workspaces` | Page rendered in the owner session without a visible main-page alert; layout and navigation checked. |
| `/workspaces/new` | Creation form renders; no workspace created. |

## Screenshots

No owner email, account name, bank values or credentials are included in these screenshots.

### Accounts — final desktop form

![Accounts form](images/cleanup-20261020/accounts-desktop.png)

### Admin — phone overview

![Admin phone overview](images/cleanup-20261020/admin-mobile.png)

### Policies — phone directory

![Policy directory](images/cleanup-20261020/policies-mobile.png)

## Still open outside this cleanup

- Successful linked-client portal and valid CA document-detail acceptance.
- Domain/Resend SMTP setup and real branded verification/recovery delivery tests. Confirm Email remains OFF by the standing decision; no default sender was enabled.
- Verified legal/operator/provider/log-retention records. The database retention monitor reports healthy, which does not verify infrastructure-provider arrangements.
- Completed downloaded-file opening, external Tally import, broader original statement-format acceptance and sustained live load acceptance.
- Paid Personal-role purchase/refund/cancellation was previously verified on another test account per the user; this cleanup did not repeat or invalidate it.
- Older deployment and expired-storage cleanup remains gated by final launch acceptance. Current production, rollback options, migrations and evidence were preserved.
- The screenshot and uploaded ZIP skills could not be read: the local file execution environment remains unavailable. No claim is made to have inspected their contents.
- Backups remain excluded at the user's request; hosting remains on Vercel.

These open items prevent a claim that switching the .com domain is the only remaining launch task.
