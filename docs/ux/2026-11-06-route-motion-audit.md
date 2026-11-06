# Bankverto UI, UX and motion audit

Date: 6 November 2026  
Repository: `formaexlabs/bankverto-web`  
Scope: 60 `app/**/page.tsx` routes, plus the shared shell, navigation, recovery states, layout CSS, motion and pricing entry.

## Basis and limits

This was a **source-level audit** of all 60 route files and their shared page systems. It is not a claim that 60 pages were opened in a real browser. Signed-in views need authenticated device screenshots, keyboard walkthroughs and assistive technology testing before visual compliance can be certified. Some routes are redirects or wrappers, not standalone screens.

Applied the uploaded `unslop_SKILL.md` as the writing filter, plus `ux-writing`, `landing-page-design`, `site-architecture`, `cro`, `onboarding`, `signup`, `paywalls`, `popups` and relevant design-system principles. The Tailwind-specific and Figma-layer instructions do not require installing Tailwind or changing Bankverto's existing CSS architecture. The previously approved Neue Corp font and original logo remain in place.

## Findings and changes

| Priority | Finding | Result |
| --- | --- | --- |
| High | Public error and 404 routes favoured signed-in workspace links and generic action labels. | Recovery now works for anonymous visitors and identifies the next action. |
| High | Public feature CTA led to signup but said "Explore Bankverto". | Replaced with "Create free account". |
| High | Small sample annotations failed AA text contrast. | Personal caption improved from about 3.66:1 to 6.84:1. Pricing sample numbers improved from about 2.18:1 to 5.85:1. |
| Medium | Motion used several easing curves and perpetual floating effects. | Added one shared deceleration curve and switched reviewed illustrations to a short entrance rather than a permanent loop. |
| Medium | Public pages used identical animation approaches without a distinct narrative moment. | Added concise, different benefit statements to the six public product pages. |
| Medium | Account detail failures gave no useful return route. | Added an actionable "Back to accounts" state. |
| Medium | The CA statements list said only "Try again". | Retry button now says "Reload client statements". |
| Medium | Focus and tactile feedback varied across page families. | Added low-specificity, sitewide keyboard focus, touch feedback and reduced-motion support. |
| Low | Some public illustrated backgrounds were gradients. | Replaced two reviewed backgrounds with flat, existing-theme colours. |

The benefit word reveal uses `IntersectionObserver`, activates once, stops observing after activation and needs no animation library. It renders readable content without JavaScript. Reduced-motion users see the final text without a transition.

## Route inventory

The middle column records what was inspected in source, not a successful live UI test.

### Public pages

| Route | Reviewed area | Applied change or decision |
| --- | --- | --- |
| \`/\` | Homepage, upload entry and mobile navigation | New benefit statement and shared motion |
| \`/features\` | Feature explanation and route to signup | Clear CTA, storyboard entrance and benefit statement |
| \`/pricing\` | Catalog explanation and checkout clarity | Contrast, static illustrations and benefit statement |
| \`/bank-statement-converter\` | Upload, review and source evidence copy | One-time scene entrance and distinct benefit statement |
| \`/personal-finance\` | Budget and account planning samples | Caption contrast and a separate planning statement |
| \`/accountant-workspace\` | Client review and workflow examples | One-time workbench entrance and practice statement |
| \`/contact\` | Contact information and privacy expectations | Shared focus and response timing |
| \`/support\` | Help and support navigation | Shared focus and response timing |
| \`/privacy\` | Privacy and processing disclosures | Shared focus and readable type |
| \`/terms\` | Contract language and legal links | Shared focus, no policy changes |
| \`/refunds\` | Cancellation and refund terms | Shared focus, no payment terms changed |
| \`/cookies\` | Cookie storage explanation | Shared focus and interaction timing |
| \`/subprocessors\` | Provider disclosures | Shared focus, no vendor claims changed |
| \`/policies\` | Recorded agreements and policy links | Shared focus, legal acceptance unchanged |
| \`/eula\` | Legacy licence redirect | Redirect preserved, no page UI |
| \`/login\` | Account entry and recovery access | Shared focus and responsive forms |
| \`/signup\` | Consent, validation and account creation | Shared focus, consent logic unchanged |
| \`/forgot-password\` | Recovery instructions and form | Shared focus and copy review |
| \`/reset-password\` | New password form and confirmation | Shared focus, auth rules unchanged |

### Personal and account pages

| Route | Reviewed area | Applied change or decision |
| --- | --- | --- |
| \`/workspaces\` | Personal or CA workspace choice | Shared focus and navigation feedback |
| \`/workspaces/new\` | Practice name setup | Shared focus, field validation retained |
| \`/upload\` | Upload intake and processing notices | Shared focus, upload dispatch untouched |
| \`/dashboard\` | Account overview and next actions | Shared focus and reduced motion |
| \`/statements\` | Statements, pagination and empty states | Shared focus, financial records untouched |
| \`/statements/[id]\` | Statement detail and transaction review | Shared focus, source evidence retained |
| \`/transactions\` | Ledger filters, card tables and review state | Shared focus, table semantics retained |
| \`/analytics\` | Period, account selector and charts | Shared focus and loading behaviour |
| \`/accounts\` | Account creation, search and archive | Shared focus and inline errors |
| \`/accounts/[id]\` | Account analytics and missing data | Actionable unavailable state added |
| \`/budgets\` | Budget form and monthly status | Shared focus, calculations untouched |
| \`/subscriptions\` | Recurring payment summary | Shared focus, estimates still qualified |
| \`/reports\` | Filtered personal reports | Shared focus, totals untouched |
| \`/assistant\` | Money Assistant consent and answers | Shared focus, AI opt in unchanged |
| \`/merchant-memory\` | Stored transaction naming rules | Shared focus, persistence untouched |
| \`/settings\` | Personal settings and account controls | Shared focus and action timing |
| \`/billing\` | Personal usage and billing history | Shared focus, payments untouched |
| \`/billing/upgrade\` | Upgrade route | Route preserved, plan gates unchanged |

### CA practice pages

| Route | Reviewed area | Applied change or decision |
| --- | --- | --- |
| \`/ca\` | Practice overview | Shared focus and navigation feedback |
| \`/ca/clients\` | Client list and creation | Shared focus, permissions untouched |
| \`/ca/documents\` | Client statement list and retry | Specific 'Reload client statements' action |
| \`/ca/documents/[id]\` | Client statement detail delegation | Shared focus and review controls |
| \`/ca/upload\` | Practice statement upload | Shared focus, entitlements untouched |
| \`/ca/review\` | Flagged transaction review queue | Shared focus, original evidence retained |
| \`/ca/reconciliation\` | Unmatched items and resolution state | Shared focus, decisions untouched |
| \`/ca/invoices\` | Register, match and reconcile invoices | Shared focus, matching rules untouched |
| \`/ca/ledger\` | Accounting category mapping | Shared focus, export data untouched |
| \`/ca/rules\` | Saved matching rules and preview | Shared focus, validation untouched |
| \`/ca/reports\` | Practice reports and account scope | Shared focus, permissions untouched |
| \`/ca/audit\` | Activity history and search | Shared focus, audit events untouched |
| \`/ca/portal\` | Client portal view | Shared focus, role checks unchanged |
| \`/ca/settings\` | Practice settings | Shared focus, membership unchanged |
| \`/ca/billing\` | CA usage and payment records | Shared focus, billing untouched |
| \`/ca/billing/upgrade\` | Upgrade route | Route preserved |
| \`/ca/support\` | Scoped practice support link | Route preserved |
| \`/ca/invites\` | Retired route shim | No feature reintroduced |
| \`/ca/requests\` | Retired route shim | No feature reintroduced |
| \`/ca/invite/accept\` | Retired route shim | No feature reintroduced |

### Owner pages

| Route | Reviewed area | Applied change or decision |
| --- | --- | --- |
| \`/admin\` | Owner home | Shared focus, owner gating unchanged |
| \`/admin/coverage\` | Bank format and model coverage | Shared focus, owner gating unchanged |
| \`/admin/diagnostics\` | Service health and diagnostics | Shared focus, diagnostics unchanged |

## Shipping and verification checklist

- [x] All 60 page file paths inventoried and source reviewed.
- [x] Public navigation, desktop and mobile styles retained.
- [x] Original logo and approved local typeface retained.
- [x] Routes, canonicals, entitlement checks, payments and processing logic unchanged.
- [x] Error states offer a concrete next action.
- [x] Source text remains in the HTML when enhancement JavaScript is unavailable.
- [x] Animation does not depend on scroll event handlers or perpetual decorative loops on the reviewed page scenes.
- [x] Reduced motion is supported.
- [x] Two measured colour pairs meet at least 4.5:1 text contrast after changes.
- [ ] Real-device screenshots and comparison at 280, 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels.
- [ ] VoiceOver and TalkBack: mobile menu, tables, dialogs, field errors and financial review controls.
- [ ] Keyboard walkthrough of all logged-in routes and destructive confirmation flows.
- [ ] Playwright or equivalent horizontal-overflow check on every page and relevant data state.
- [ ] Production Core Web Vitals and CPU profiling to quantify any motion impact.
- [ ] Manual check of every data state: loading, empty, error, partial and populated.

## Guardrails for later changes

Prefer one primary action per task and a secondary link only when it helps. Errors should name what failed and the next step. Avoid invented customer counts, pricing, reliability numbers or implied bank feeds. Keep the two workspaces separate, keep the Converter accessible through Features and its SEO URL, and keep financial evidence and source values unmodified. Use short, reversible UI diffs. Never change financial or permission behaviour to solve a layout issue.
