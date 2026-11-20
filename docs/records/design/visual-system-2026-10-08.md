# Visual system review — 8 October 2026

The shared design layer now gives Personal and CA workflows a consistent application frame, breadcrumbs, type hierarchy, warm surfaces, tables, form controls, empty/access states and responsive composition. Public entry, pricing, workspace choice, recovery, support, policy and error pages use the same semantic color and surface tokens with appropriate reading and display scales.

## Implementation

- Warm Limestone/Chalk/Obsidian surfaces with Ember accents; the existing logo and favicon are unchanged.
- Existing licensed Plus Jakarta Sans and Instrument Serif fonts retained. The attached Neue Corp personal-use font is not introduced into the commercial website.
- Workspace breadcrumbs and Help/Workspaces shortcuts preserve explicit CA workspace IDs and require no new API calls.
- Dashboard workload and metric panels have distinct hierarchy. Tables retain exact financial formatting and underlying chart values.
- Forms, Settings, Assistant and support use measured sections. Public policies use a bounded reading panel. Focus, pressed and reduced-motion states remain supported.
- No billing, entitlement, processing, quota, deletion, database or financial calculation behavior changed.

## Route inventory

All 49 page source files participate in this audit. Redirect pages retain their existing navigation. Dynamic detail, global-admin and paid content share the same component styles; source coverage does not imply that every permission or populated-data state was opened in the QA session.

| Route | Source |
|---|---|
| `/accounts` | `app/accounts/page.tsx` |
| `/admin/coverage` | `app/admin/coverage/page.tsx` |
| `/admin` | `app/admin/page.tsx` |
| `/analytics` | `app/analytics/page.tsx` |
| `/assistant` | `app/assistant/page.tsx` |
| `/billing` | `app/billing/page.tsx` |
| `/billing/upgrade` | `app/billing/upgrade/page.tsx` |
| `/budgets` | `app/budgets/page.tsx` |
| `/ca/audit` | `app/ca/audit/page.tsx` |
| `/ca/billing` | `app/ca/billing/page.tsx` |
| `/ca/billing/upgrade` | `app/ca/billing/upgrade/page.tsx` |
| `/ca/clients` | `app/ca/clients/page.tsx` |
| `/ca/documents/[id]` | `app/ca/documents/[id]/page.tsx` |
| `/ca/documents` | `app/ca/documents/page.tsx` |
| `/ca/invite/accept` | `app/ca/invite/accept/page.tsx` |
| `/ca/invites` | `app/ca/invites/page.tsx` |
| `/ca/ledger` | `app/ca/ledger/page.tsx` |
| `/ca` | `app/ca/page.tsx` |
| `/ca/portal` | `app/ca/portal/page.tsx` |
| `/ca/reconciliation` | `app/ca/reconciliation/page.tsx` |
| `/ca/reports` | `app/ca/reports/page.tsx` |
| `/ca/requests` | `app/ca/requests/page.tsx` |
| `/ca/review` | `app/ca/review/page.tsx` |
| `/ca/rules` | `app/ca/rules/page.tsx` |
| `/ca/settings` | `app/ca/settings/page.tsx` |
| `/ca/support` | `app/ca/support/page.tsx` |
| `/ca/team` | `app/ca/team/page.tsx` |
| `/ca/upload` | `app/ca/upload/page.tsx` |
| `/cookies` | `app/cookies/page.tsx` |
| `/dashboard` | `app/dashboard/page.tsx` |
| `/forgot-password` | `app/forgot-password/page.tsx` |
| `/login` | `app/login/page.tsx` |
| `/merchant-memory` | `app/merchant-memory/page.tsx` |
| `/` | `app/page.tsx` |
| `/pricing` | `app/pricing/page.tsx` |
| `/privacy` | `app/privacy/page.tsx` |
| `/reports` | `app/reports/page.tsx` |
| `/reset-password` | `app/reset-password/page.tsx` |
| `/settings` | `app/settings/page.tsx` |
| `/signup` | `app/signup/page.tsx` |
| `/statements/[id]` | `app/statements/[id]/page.tsx` |
| `/statements` | `app/statements/page.tsx` |
| `/subscriptions` | `app/subscriptions/page.tsx` |
| `/support` | `app/support/page.tsx` |
| `/terms` | `app/terms/page.tsx` |
| `/transactions` | `app/transactions/page.tsx` |
| `/upload` | `app/upload/page.tsx` |
| `/workspaces/new` | `app/workspaces/new/page.tsx` |
| `/workspaces` | `app/workspaces/page.tsx` |

## Validation

Local checks: all 15 regression suites, TypeScript and production build pass. Lint has no errors and 33 existing warnings. Browser review and deployment outcomes are recorded in the pull request.

The available browser viewport is desktop. Responsive grids and 44px phone controls are retained and source checked; an authenticated phone/tablet screenshot is not claimed. Free-workspace access screens are reviewed without changing entitlements to reach paid or global-admin content.
