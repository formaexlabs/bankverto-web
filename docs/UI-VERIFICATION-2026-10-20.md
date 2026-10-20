# Bankverto UI and flow verification — 20 October 2026

Live website: https://bankverto.vercel.app  
Production commit: `9d335978edc8ea4c8033c209fec05bc64309c768`  
Production deployment: `dpl_EYc5NHYpRbGhvxc1rAUfRut4zvU5` (READY; production alias assigned).

The page inventory contains 52 routes. Every route was visited in this browser review. The route matrix distinguishes normal pages, signed-in redirects, retired routes, an owner without client-portal access, and a CA document boundary check. Successful client-portal and valid CA document-detail flows still need an appropriate client session and CA statement fixture.

## Released fixes

- Align Personal and CA workspace card titles and actions by giving each card a matching label row.
- Put Account settings and its description before the current-policy acknowledgement. Compact the acknowledgement and highlight its legal links while preserving the required checkbox and acceptance action.
- Stack CA editor fields and actions. Desktop ledger fields now span 557.6 px of panel content, instead of the observed 243.2 px beside the action button.
- Keep the Bankverto logo and home link visible on phone sign-in and sign-up pages.
- Use the same Import → Review → Export labels throughout the account-entry explanation.
- Correct singular/plural statement and transaction labels on Overview and account details.
- Group Admin activity metrics into a compact summary. The final live 320 px check measured two 137.9 px columns and a 280.8 px summary height; the intermediate one-column layout measured 561 px. A shared responsive override discovered in the production retest was corrected in PR #141.
- Remove one layer of nested Admin diagnostics panel padding.
- Remove duplicate inner branding on workspace 404 screens while retaining the persistent navigation.
- Align policy summaries with the following body text. At 320 px, both start at x=38.8 px.
- Replace the vague pricing introduction with “Plans for your statements” and a direct explanation of Personal and CA workspace choices.

The existing licensed Plus Jakarta Sans and Instrument Serif font system remains the design basis.

Changes: [PR #139](https://github.com/formaexlabs/bankverto-web/pull/139), [PR #140](https://github.com/formaexlabs/bankverto-web/pull/140), [PR #141](https://github.com/formaexlabs/bankverto-web/pull/141).

## Verification evidence

- Preview and production builds reached READY after the existing npm prebuild chain, Next compilation and TypeScript checks.
- Chrome review covered public pages, account entry, Personal Finance, CA owner pages, Admin, Settings, public policies and error states.
- Representative responsive layouts were inspected at widths 320, 390, 768, 1024, 1363, 1536 and 1920 px. All recorded page-width measurements stayed within their viewport. The matrix lists widths recorded for each route; it does not imply every route was tested at every width.
- Workspace chooser title and action baselines match. At the 1536 px check, both titles began at y=430.8 px and both action rows at y=568.8 px.
- Password reveal/hide works. Sign-up acknowledgement checkboxes remain initially unchecked, the submit action remains disabled without acknowledgement, and legal links remain highlighted and underlined.
- Phone navigation opens and closes. Account password fields remain required with an eight-character minimum. Global sign-out confirmation opens and cancels.
- Page search filters to Ledger mapping and opens it with the same selected CA workspace ID.
- Pricing switches between workspace families and monthly/annual pricing. “Show free only” leaves one free plan card.
- Personal export and CA scheduled-export dialogs open, show the expected fields, fit phone layouts and close. No completed download or accounting import is established by this dialog check.
- CA client creation and invoice registration forms open; invoice entry cancels. Rule editing opens the selected synthetic rule and cancelling returns to the creation form.
- A Personal statement ID opened through the selected CA document route returns 404 without showing the statement.
- Selecting the existing synthetic CA client reveals the upload UI and processing availability check completes.

No payments, policy acceptances, account password changes, sign-outs, customer messages, deletions, or processing uploads were performed in this UI pass.

## Screenshots

### Workspace chooser

![Aligned workspace titles and actions](ui-evidence/desktop-workspaces.png)

### CA ledger editor

![Full-width ledger fields and separate action row](ui-evidence/desktop-ledger.png)

### Mobile account entry

![Mobile sign-up with visible Bankverto branding](ui-evidence/mobile-auth.png)

### Mobile policy

![Policy introduction aligned with body text](ui-evidence/mobile-policy.png)

### Final mobile Admin

![Compact two-column owner summary](ui-evidence/mobile-admin.png)

Screenshots are kept in the private project repository. Authenticated account-email and financial-detail screenshots were excluded from this evidence set.

## Route matrix

“Page rendered and inspected” records the page/layout review in the available owner session. It does not certify every mutation, role or external integration.

| Route | Result | Recorded viewport widths |
| --- | --- | --- |
| `/` | Page rendered and inspected | 320, 1920 |
| `/accounts` | Page rendered and inspected | 1536 |
| `/accounts/[id]` | Page rendered and inspected | 1363, 1536 |
| `/admin` | Page rendered and inspected | 320 |
| `/admin/coverage` | Page rendered and inspected | 1536 |
| `/analytics` | Page rendered and inspected | 1024, 1536 |
| `/assistant` | Page rendered and inspected | 1536 |
| `/billing` | Page rendered and inspected | 320, 1536 |
| `/billing/upgrade` | Page rendered and inspected | 1536 |
| `/budgets` | Page rendered and inspected | 1536 |
| `/ca` | Page rendered and inspected | 1536 |
| `/ca/audit` | Page rendered and inspected | 1536 |
| `/ca/billing` | Page rendered and inspected | 1536 |
| `/ca/billing/upgrade` | Page rendered and inspected | 1536 |
| `/ca/clients` | Page rendered and inspected | 320, 1536 |
| `/ca/documents` | Page rendered and inspected | 1536 |
| `/ca/documents/[id]` | 404 boundary checked; valid CA document view not verified | 320, 1536 |
| `/ca/invite/accept` | Retired route redirects to Workspaces | 1536 |
| `/ca/invites` | Retired route redirects to CA Documents | 1536 |
| `/ca/invoices` | Page rendered and inspected | 320, 1536 |
| `/ca/ledger` | Page rendered and inspected | 320, 768, 1536 |
| `/ca/portal` | Owner denied without client link; client success path not verified | 1536 |
| `/ca/reconciliation` | Page rendered and inspected | 1536 |
| `/ca/reports` | Page rendered and inspected | 320, 1024, 1536 |
| `/ca/requests` | Retired route redirects to CA Documents | 1536 |
| `/ca/review` | Page rendered and inspected | 1536 |
| `/ca/rules` | Page rendered and inspected | 320, 1536 |
| `/ca/settings` | Page rendered and inspected | 320, 1536 |
| `/ca/support` | Page rendered and inspected | 1536 |
| `/ca/upload` | Page rendered and inspected | 320, 1536 |
| `/contact` | Page rendered and inspected | 1536 |
| `/cookies` | Page rendered and inspected | 1536 |
| `/dashboard` | Page rendered and inspected | 390, 1363, 1536 |
| `/forgot-password` | Form inspected; real email/recovery flow deferred | 1536 |
| `/login` | Signed-in redirect; signed-out preview form inspected | 320, 390, 1536 |
| `/merchant-memory` | Page rendered and inspected | 1536 |
| `/pricing` | Page rendered and inspected | 320, 1536 |
| `/privacy` | Page rendered and inspected | 320, 1536 |
| `/refunds` | Page rendered and inspected | 1536 |
| `/reports` | Page rendered and inspected | 320 |
| `/reset-password` | Form inspected; real email/recovery flow deferred | 1536 |
| `/settings` | Page rendered and inspected | 320, 390, 768, 1363, 1536 |
| `/signup` | Signed-in redirect; signed-out preview form inspected | 320, 390, 1536 |
| `/statements` | Page rendered and inspected | 1024, 1536 |
| `/statements/[id]` | Page rendered and inspected | 1536 |
| `/subscriptions` | Page rendered and inspected | 1536 |
| `/support` | Page rendered and inspected | 1536 |
| `/terms` | Page rendered and inspected | 1536 |
| `/transactions` | Page rendered and inspected | 390, 1536 |
| `/upload` | Page rendered and inspected | 1536 |
| `/workspaces` | Page rendered and inspected | 768, 1536, 1920 |
| `/workspaces/new` | Page rendered and inspected | 1536 |

## Remaining acceptance and access limits

- The current owner CA practice has no statements. The valid CA document-detail view and successful client-role portal flow were unavailable in this session; the negative states were checked.
- The user's previous paid-role acceptance on a separate test account remains recorded as prior work. This owner session uses administrator access and does not replace that evidence.
- Real branded verification/recovery emails and domain/SMTP verification remain deferred. No Auth setting was changed during this pass.
- Completed downloaded-file opening, external Tally import, broader original-format acceptance and sustained dual-workspace load remain separate acceptance items.
- Verified legal/operator/provider agreements, infrastructure log retention and operational records remain unresolved. Viewing published policy pages does not verify those arrangements.
- Older deployment and expired-storage cleanup remains tied to the broader final verification checkpoint. No production rollback or recovery data was deleted in this UI pass.
- The local execution environment was unavailable. Attached ZIP instructions, uploaded skill bundles and the uploaded font package could not be opened from their supplied scratch paths. No claim is made that they were read or applied. Local builds/tests were unavailable; verification used the connected repository, Vercel builds and Chrome.
- Applicable available Product Design audit, Refero typography/craft and human-prose guidance were read. Refero's live research service returned a subscription requirement, so no paid research was purchased.
- Browser-control navigation occasionally timed out. Subsequent DOM reads and screenshots established the final page state; those tool timeouts were not treated as application failures without supporting evidence.
- This release improves UI and flow consistency. Full production launch acceptance remains incomplete.
