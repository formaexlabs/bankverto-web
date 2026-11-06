# BankVerto — Product, Surface Modes & Revamp Acceptance

**Active edition:** 6 November 2026. This is a continuation of the existing BankVerto SaaS; it is not a new product concept.

## Product promise
Convert supported financial statements into source-traceable structured transactions, verify extracted rows against the original evidence, and export checked data. Serve Personal Finance users managing their own records and chartered accountants managing separated client records. Copy should answer: *what happens to my file, what can I check, and what can I export?* Avoid generic buzzwords, fabricated speed/accuracy claims and unsupported integrations.

## Product invariants (non-visual)
- Keep existing brand mark and favicon; use licensed Neue Corp.
- Do not change parser/extraction, queue, billing, auth, plan entitlements, document access, transaction arithmetic, export schema or deletion behavior as a side effect of a styling pass.
- No fabricated transactions or merchant identities; preserved original narration is always inspectable.
- Backend is the source of truth for processing progress, readiness, quotas, financial calculations, permissions and entitlement display.
- CA clients and workspace access remain correctly scoped. Admin remains owner-only.
- User files and sample marketing data must remain explicitly distinct. Sample hero figures: opening INR 70,000, salary +42,000, payments −8,420 and −1,249, closing INR 102,331.
- Paid format claims and checkout currency follow actual entitlements/provider availability. The marketing hero offers an *illustrative* XLSX/CSV/JSON preview, not a promise of every output on the Free plan.
- Production domain stays bankverto.com. Do not advertise removed third-party direct integrations.

## Route inventory and surface decisions
### Persuade — authored editorial hierarchy
- `/`, `/features`, `/pricing`, `/bank-statement-converter`, `/personal-finance`, `/accountant-workspace`.
- Homepage: proof-of-product stage in first viewport; real upload action goes to existing authorized `/upload` route. Keep the current plan/catalog data contract.
- Other landing pages: explain supported formats and error/review limitations clearly; adapt existing preview components; preserve SEO and metadata.

### Operate — accessible, dense and fast
- Conversion flow: `/upload`, `/statements`, `/statements/[id]`, `/transactions`, `/accounts`, `/accounts/[id]`, `/dashboard`, `/analytics`, `/budgets`, `/reports`, `/subscriptions`, `/merchant-memory`, `/assistant`.
- CA practice: `/ca`, `/ca/clients`, `/ca/documents`, `/ca/documents/[id]`, `/ca/upload`, `/ca/review`, `/ca/reconciliation`, `/ca/ledger`, `/ca/invoices`, `/ca/rules`, `/ca/reports`, `/ca/audit`, `/ca/settings`, `/ca/billing`, `/ca/portal`, `/ca/support` and access/legacy route screens.
- Auth/workspace/account: `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/settings`, `/billing`, `/billing/upgrade`, `/ca/billing/upgrade`, `/workspaces`, `/workspaces/new`.
- Owner-only `/admin` and diagnostic/coverage children retain server protections. Styling is not authorization.

### Read — long-form ergonomic layouts
- `/privacy`, `/policies`, `/terms`, `/eula`, `/cookies`, `/refunds`, `/subprocessors`, `/contact`, `/support` and error/not-found pages.

## User-visible behavior acceptance
1. First impression: clear "bank PDF to reviewed rows" promise, interactive sample format toggle, source narration and arithmetically consistent figures.
2. Upload: obvious file selection, current plan's allowance, explicit PDF-password-needed/error states, status derived from the processing API, no fake progress bars or local OCR claims.
3. Tables: dates and amounts numerically aligned, original bank narration not confused with cleaned transaction description, appropriate empty state, no unusable 7-row mobile cards.
4. CA: client scoping and review states unmistakable, not blocked by decorative motion.
5. Pricing: current provider availability and limits correctly shown; no visual implication that unavailable payments work.
6. Accessibility: 44px controls, 16px inputs, keyboard navigation, focus styles, ARIA where necessary, reduced-motion path.
7. Stress: 60-character NEFT narration, INR 99,99,99,999.99 amount, no rows, password-required PDF, failed upload and month-end quota; no horizontal document overflow at 375px.
8. CSS: zero new transition-all or scale(0); animation 300ms ceiling outside marketing entrance; 120ms reduced-motion opacity.
9. Verification: run lint, typecheck, smoke/regression and build on feature branch; only promote after a passing preview QA cycle and explicit approval.

## Rollback
Production `main` remains the deployment baseline until release. Backup branch and annotated tag: `backup/pre-ui-motion-revamp` / `v-backup-pre-revamp`, pointing to `7766d4b3c6f779f10b466f18e1ae1c23bc198191`. Do not move or delete these refs.

## Delivery gate (must be reported honestly)
[1. Direction & Tokens] [2. Anti-Slop Filter] [3. Interaction & Motion States] [4. Layout, Optical & Rollback Readiness] — distinguish "implemented", "tested", "failed" and "unverified" for each.
