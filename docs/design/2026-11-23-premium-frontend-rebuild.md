# Bankverto premium frontend rebuild — design and delivery contract

Date: 2026-11-23. Status: implementation blueprint; not proof of release or visual QA.

## Source and authority

This plan follows the accessible Gemini conversation **“Crafting a Premium SaaS Website”** and the design references requested on 2026-11-23. Its recommendations are design direction, not verified statements about live features. The source itself explicitly says Gemini could inspect only the uploaded ZIP tree, not source contents. Here the current `formaexlabs/bankverto-web` main branch was inspected.

**Precedence:** live repo/business rules and backend authority > security/privacy/legal truth > actual accessibility and usability > aesthetic references. Retain existing Bankverto logo, marks, licensed Neue Corp font files, workspace scopes, payment/auth/security paths and accurate statement evidence. Do not copy proprietary competitor UI.

## Findings in the current repo

- The root `app/layout.tsx` imports more than thirty CSS files; `app/globals.css`, `app/styles/system/*.css`, `app/styles/revamp-v2.css`, responsive patches and route modules overlap. Stop appending independent global "polish" layers. Make the system files canonical, and migrate route-specific overrides one family at a time, removing superseded declarations only after comparison at all breakpoints.
- `DESIGN.md` and `docs/design/design-system.md` disagree on some colors, widths, font assumptions, and radii. This contract uses the **newer active direction in `DESIGN.md`**. Retire contradictory declarations after migration.
- `HomeV2Hero.tsx` **already has** an interactive synthetic source-to-table/CSV/XLSX/JSON example. `HomeExperience.tsx` duplicates some of its explanation. Improve evidence linkage and layout; do not introduce a fake live OCR sandbox or misleading “verified” label.
- `WorkspaceCommand.tsx` already implements Ctrl/⌘K page search and an accessible modal. Extend existing destinations only where backed by permissions and data; don't create another command palette.
- `ProcessingStatus.tsx` maps backend stages and exceptional states. Do not replace them with invented “native parse / AI clean” percentages; use live stage/status truth and error handling.
- `PricingCheckout.tsx` already segments Personal and CA and monthly/yearly billing, using provider currency and entitlement logic. Retain the behavior and re-skin controls without changing checkout authority.
- The project already uses Lucide. Standardize its stroke/size before considering an additional icon package. No unproven library replacement is needed.

## Visual system

| Decision | Canonical direction |
| --- | --- |
| Brand | Existing Bankverto SVG assets and licensed Neue Corp, unchanged |
| Canvas | Warm near-ivory `#F7F6F2` / existing active light canvas; stone `#EEE7D8` only for deliberate section contrast |
| Working surface | `#FFFFFF` or existing near-white paper token |
| Ink | Near-black `#28231F`, subdued meta `#61594F`; verify AA contrast against the actual background |
| Action accent | Ember `#FC5000`, one primary CTA per screen; use deep variant for small text/focus so contrast passes |
| Separators | Hairline ~1px warm neutral / tokenized alpha; no redundant nested panel borders |
| Corner geometry | Controls 8px, work panels 12px, special public/hero frames up to 16px; no over-rounded badges/pills everywhere |
| Layout | Content max 1280px, 12-column editorial public grid where appropriate, 232px workspace rail, touch-safe phone gutters |
| Typography | Neue Corp as actually licensed/configured; clamp display headings, line-height ~1.08–1.15 where it fits, tracking ~-.035em, body reading width 55–65ch, tabular digits and numeric alignment |
| Motion | Press ~140ms; menu ~180ms; drawer enter <=260ms; state changes <=200ms; no gratuitous scroll reveals/number animation |
| Icons | Lucide 1.5px stroke when legible, consistent sizes, real labels for important actions |
| Texture | Only test ~2% grain on broad public paper surfaces if performance/legibility are unaffected; never on ledger cells or overlays |

The original `app/globals.css` and `app/styles/system/` govern these tokens. Keep page modules for layout details, not conflicting palettes. No universal `transition:all`, glassmorphism, animated amounts, excessive shadows, arbitrary z-index stacking or strong gradients.

## Universal component contract

Migrate existing behavior into a small set of patterns rather than creating duplicate unused components:
1. **Button/LinkButton**: primary/secondary/danger, pending, disabled, focus-visible, 44px touch target, unambiguous action label.
2. **Surface/Section**: flat working panel with intentional spacing; separators rather than panel-on-panel nesting.
3. **Segmented control**: keyboard accessible, visible selected state, controlled from existing billing/workspace state.
4. **Data grid/TableFrame**: preserved semantic headers, keyboard actions, sticky header where supported, tabular right-aligned amounts, source evidence.
5. **Dropzone**: file type, size, password and error states; drag/focus feedback; never imply anonymous uploads work if auth is required.
6. **Sheet/Dialog**: accessible focus trap, escape/backdrop behavior, focus return, reduced motion and correct destructive confirmation.
7. **Status/Stepper**: true backend states, bounded recovery actions, no fake progress. Error/waiting/password/partial-success states are first-class.
8. **CommandMenu**: extend existing `WorkspaceCommand`; destinations must be permission-filtered, never leak client names to unauthorized users.

## Page-family reconstruction matrix

| Family / routes | Signature treatment | Evidence / no-confusion rule |
| --- | --- | --- |
| Home `/` | Asymmetric editorial hero; *clearly synthetic* interactive PDF-to-ledger preview; useful proof above fold | Show original narration, exact sample arithmetic; honest eligibility CTA |
| Public features `/features`, `/features/[conversion]`, `/personal-finance/*`, `/accountant-workspace` | Purpose-built vignettes and 65ch editorial copy, CTA relevant to each format/feature | Do not claim universal banks, guaranteed OCR, unsupported Tally or real-time integrations |
| Pricing `/pricing`, Personal/CA `/billing/*`, `/ca/billing/*` | Controlled family/interval switch, 2–3 relevant tiers, accurate feature matrix | Currency, quotas and checkout availability sourced from catalog/provider, not UI text |
| Auth `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/*` | One-task centered form, restrained side proof, clear confirmation and resend | Do not expose account existence, protect rate limits and callback routing |
| Workspace setup `/workspaces/*` | Explicit Personal vs CA chooser; clear ownership, roles and next action | No permission change in presentation logic |
| Personal dashboard `/dashboard`, `/analytics`, `/accounts/*` | One financial summary strip, concise trends, scoped account filters | Precision, currency and empty data must stay truthful |
| Personal planning `/budgets`, `/subscriptions`, `/assistant`, `/reports` | Reviewable numeric insights, editable budgets, clear source periods, readable chart labels | No fabricated forecasts or chatbot capabilities |
| Upload `/upload`, `/ca/upload` | One obvious dropzone, format help on demand, real job handoff/status | Password, quota, consent, size, retries and failures visible |
| Documents `/statements/*`, `/ca/documents/*` | Status timeline + compact transactions + source evidence drawer, export affordance | Distinguish pending, partial, failed and verified results |
| Transactions `/transactions`, `/ca/ledger`, `/ca/review` | Dense keyboard-friendly table desktop; concise record cards phone; contextual evidence | Preserve original narration, category override and exact amounts |
| CA practice `/ca`, `/ca/clients`, `/ca/invoices`, `/ca/reconciliation`, `/ca/audit`, `/ca/reports`, `/ca/rules` | Operational 232px rail, client context, exception queue, audit trail and batch actions | No cross-client leakage or unsupported automation |
| Settings/support `/settings`, `/ca/settings`, `/support`, `/contact` | Group by task; editable details, billing, privacy and help separated | Keep destructive actions deliberate |
| Admin `/admin/*` | Operational tables, alerts, readable logs and permission-aware actions | Owner-only checks remain server-enforced |
| Legal `/privacy`, `/policies`, `/terms`, `/cookies`, `/subprocessors`, `/refunds`, `/eula` | Stable editorial reading column, mobile TOC, accessible tables | Claims must follow actual retention, subprocessors and terms |
| `/error`, `/not-found`, loading/empty states | Short cause, useful recovery CTA, local skeletons | No inaccessible dead ends or deceptive success states |

Redirect/retired routes must remain redirects, not be repopulated with obsolete features.

## Use of requested resources

- **shadcn/ui**: accessibility/composition patterns; selectively adopt compatible code rather than replacing working controls wholesale.
- **coss ui (Origin UI successor)**: Base UI-based form/data patterns; prefer one primitive architecture, do not mix Base UI and Radix unnecessarily in a single component.
- **Magic UI / Aceternity**: selectively use animation ideas on *public* product proof only; avoid marquee/beam/glow noise in finance workspaces.
- **motion-primitives**: tasteful state transitions or accessible disclosure patterns where CSS is insufficient.
- **Recent / Lapa Ninja**: reference editorial pacing and authentic finance/product composition; do not clone layouts or copy.
- **Emil Kowalski / Rauno craft**: study duration, spring, continuity, reduced motion and placement.
- **Lucide / Phosphor**: compare sets; retain Lucide as the current library to prevent inconsistency.
- **fffuel**: optional generated paper grain on public canvas after testing legibility and bytes.
- **meta/astryx**: verified as a **beta React 19+ component design system**, not a drop-in animation engine. It publishes core/themes and uses StyleX internally. Pilot one isolated *noncritical* leaf component only after an npm/Next compatibility and bundle/accessibility check; no simultaneous global redesign-system migration. No Astryx package installed by this spec.

## Delivery gates: phase by phase, no blind main merge

**P1 — Foundation & truth.** Record canonical tokens and UX contract; fix hero language, evidence interactions and optical hierarchy; audit CSS cascade. Keep all protected code paths untouched.

**P2 — Public funnel.** Home layout, conversion guides, feature stories, price switching, trust/privacy copy, mobile navbar/footer; test SEO metadata and conversion flows.

**P3 — Personal app.** Shared shell, transaction table, processing, statements, dashboard, analytics, budgets, subscription manager, assistant, reports, settings and auth.

**P4 — CA app.** Client directory, upload, ledger, invoice/reconciliation review, reports, audit, rules, billing and settings.

**P5 — Consolidation & QA.** Delete only proven superseded CSS/classes, icons and duplicate UI; test all routes/roles, animation preference and browser/mobile sizes. Release via reviewable PRs with reversibility.

### Acceptance and verification

At widths **320, 375, 390, 660, 768, 1024, 1440 and 1920** inspect no document-body overflow, financial amounts not clipped, 44px tappable actions, 16px input text on mobile, keyboard-only flows, zoom/reflow, adequate contrast, reduced motion, error/loading/password states, and no layout shift from fonts.

Run available lint/typecheck/unit/build and manual synthetic-data end-to-end smoke tests: signup/login, upload, processing, Personal and CA review, export, upgrade/checkout guardrails, settings and deletion. Validate actual checkout/webhook/entitlement behavior separately; UI changes are not permission to bypass it. Measure LCP, CLS, INP and client-bundle impact before/after. Do not merge or deploy until the test gates and rollback path are verified.
