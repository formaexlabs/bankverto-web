# UI and layout audit — 5 October 2026

All 48 route definitions and their shared components were reviewed. The live signed-in browser visited every route, including redirects and access gates. Forty-three distinct page layouts were inspected as static snapshots of their actual rendered markup with the deployed CSS at 320, 375, 768 and 1280 CSS-pixel viewport widths. A scrollbar reduces the available content width by 10px. Snapshots test CSS layout, not touch hardware or interaction inside the snapshot.

## Changes and evidence

| Priority | Finding | Resolution |
|---|---|---|
| P1 | Personal task headings reached 68–80px; labels and table headers reached 8–9px. | Task headings use a consistent 32–44px desktop scale, with 30–36px on phones. Operational metadata and table headers start at 12px; table body text is 14px. |
| P1 | Mobile transaction and review badges forced intrinsic grid tracks outside their record. | Constrain nested grid tracks and wrap evidence badges. Inputs retain 16px text and 44px height on phones. Final deployed phone verification recorded separately below. |
| P1 | Recent statements, coverage and Tally preview lacked complete phone-table behavior. | All application tables use record cards on phones, with data labels and explicit column-header scope. Wide desktop ledgers retain scrolling inside their own wrapper. |
| P2 | Rule and ledger controls used placeholders instead of visible labels. | Added persistent labels, two-column desktop fields and one-column phone fields; creation panels collapse when records already exist. |
| P2 | Paragraph errors inherited tiny uppercase badge styling. | Feedback messages use full-width readable text, normal capitalisation, wrapping and clear retry actions. |
| P2 | Auth heading described the marketing story rather than the task. | Sign-in/account-creation forms now own the h1; the supporting story uses h2. |
| P2 | Keyboard users had no skip link, and dialog locking could move focus outside its modal. | Added a keyboard skip link. Confirmation dialogs keep their focus trap throughout submission and restore trigger focus on closing. |
| P2 | Progress animations changed layout width. | Determinate processing progress animates scaleX with the real progress fraction. Reduced-motion rules remain in force. |

## Coverage

| Route | Review |
|---|---|
| `/` | Source + live page state + four responsive widths |
| `/accounts` | Source + live page state + four responsive widths |
| `/admin` | Source + live access-denied state + four responsive widths; privileged view not exercised |
| `/analytics` | Source + live page state + four responsive widths |
| `/assistant` | Source + live page state + four responsive widths |
| `/billing` | Source + live page state + four responsive widths |
| `/billing/upgrade` | Source + live page state + four responsive widths |
| `/budgets` | Source + live page state + four responsive widths |
| `/ca` | Source + live page state + four responsive widths |
| `/ca/audit` | Source + live page state + four responsive widths |
| `/ca/billing` | Source + live page state + four responsive widths |
| `/ca/billing/upgrade` | Source + live page state + four responsive widths |
| `/ca/clients` | Source + live page state + four responsive widths |
| `/ca/documents` | Source + live page state + four responsive widths |
| `/ca/documents/[id]` | Source + completed statement + four responsive widths |
| `/ca/invite/accept` | Retired redirect to CA documents verified; destination responsive layout checked |
| `/ca/invites` | Retired redirect to CA documents verified; destination responsive layout checked |
| `/ca/ledger` | Source + available account state + four responsive widths; paid/role-specific states not granted for testing |
| `/ca/portal` | Source + live no-client-access state + four responsive widths; eligible client view not exercised |
| `/ca/reconciliation` | Source + live page state + four responsive widths |
| `/ca/reports` | Source + available account state + four responsive widths; paid/role-specific states not granted for testing |
| `/ca/requests` | Retired redirect to CA documents verified; destination responsive layout checked |
| `/ca/review` | Source + live page state + four responsive widths |
| `/ca/rules` | Source + available account state + four responsive widths; paid/role-specific states not granted for testing |
| `/ca/settings` | Source + live page state + four responsive widths |
| `/ca/support` | Source + live page state + four responsive widths |
| `/ca/team` | Source + available account state + four responsive widths; paid/role-specific states not granted for testing |
| `/ca/upload` | Source + live page state + four responsive widths |
| `/cookies` | Source + live page state + four responsive widths |
| `/dashboard` | Source + live page state + four responsive widths |
| `/forgot-password` | Source + live page state + four responsive widths |
| `/login` | Source/component review; signed-in redirect to workspace picker verified |
| `/merchant-memory` | Source + live page state + four responsive widths |
| `/pricing` | Source + live page state + four responsive widths |
| `/privacy` | Source + live page state + four responsive widths |
| `/reports` | Source + available account state + four responsive widths; paid/role-specific states not granted for testing |
| `/reset-password` | Source + live page state + four responsive widths |
| `/settings` | Source + live page state + four responsive widths |
| `/signup` | Source/component review; signed-in redirect to workspace picker verified |
| `/statements` | Source + live page state + four responsive widths |
| `/statements/[id]` | Source + completed statement + four responsive widths |
| `/subscriptions` | Source + live page state + four responsive widths |
| `/support` | Source + live page state + four responsive widths |
| `/terms` | Source + live page state + four responsive widths |
| `/transactions` | Source + live page state + four responsive widths |
| `/upload` | Source + live page state + four responsive widths |
| `/workspaces` | Source + live page state + four responsive widths |
| `/workspaces/new` | Source + live page state + four responsive widths |


## Validation and limits

- Production build and typecheck pass. Lint: zero errors, 31 existing warnings. First deployment CI passed all configured checks. Final deployment confirmation is recorded after publication.
- Routing, workspace-upgrade, session/settings and mobile/database contracts pass. The processing-status contract checks scaleX against the actual progress fraction.
- Tested semantic foreground/background contrast ratios: body/canvas 15.07:1; muted/canvas 4.99:1; placeholder/white 5.40:1; link/focus/white 7.33:1; warning 6.54:1; success 6.81:1; error 6.57:1. This is not a blanket accessibility certification.
- Manual craft detector identified layout transitions on progress/chart bars and a thick reconciliation selection border. Layout transitions were removed in favour of transform/opacity, and the selection border was reduced to 1px.
- Audit scores on the 0–4 rubric: accessibility 3; responsive layout 3; visual consistency 3; implementation integrity 3; performance 2. Performance requires measured field data and tax-season load testing for a higher score.
- Physical phones/tablets, screen-reader testing, signed-out positive authentication, eligible paid/global-admin/client workflows and sustained tax-season load were not exercised. Existing access checks were preserved; no customer records or entitlements were changed.
- The temporary static inspection page is removed from the final deployment. Snapshots are kept only in the browser during inspection.
- Razorpay remains deferred.

## Final deployed confirmation

Pending final production verification of corrected mobile rows and CI.
