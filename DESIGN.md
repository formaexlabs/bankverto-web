# Visual Direction 02 — 6 November 2026 (active baseline)

**2026-11-23 rebuild contract:** See the consolidated premium frontend rebuild contract below. It records the reviewed Gemini guidance, current repo discrepancies, page-family scope, phased migration and evidence-based acceptance gates. Keep this brand and financial-truth contract; do not add unverified capabilities or another global CSS overlay.

The product's visual test is *jo dikhta hai, woh bikta hai*: show evidence of the conversion before promising benefits. The public hero uses a real-looking **explicitly synthetic** statement with matching dates, amounts, balance arithmetic and original narrations beside an interactive Table / CSV / XLSX / JSON preview. The sample is not connected to extraction services and cannot be described as real customer data or a live conversion.

**Physical mood:** Swiss archival ledger clarity × warm tactile financial instrument. Warm ivory paper (#fbf7f0), near-black ink (#28231f), restrained espresso (#403029) and existing Ember orange (#fc5000). Cool blue, navy and blue-green are deliberately excluded from decorative surfaces; true green is reserved for positive financial and success states. No dark navy with purple glow, generic three-column icon cards, decorative glass overlays, new logo or new font package. Use the existing licensed Neue Corp files and immutable logo/favicons.

**Liveliness dials:**
- Public / pricing / feature landings: ENERGY Poised · RHYTHM Editorial · MOTION Choreographed.
- Converter / Personal / CA / auth / settings / billing / admin: ENERGY Calm · RHYTHM Uniform · MOTION Tactile.
- Legal and support reading surfaces: ENERGY Calm · RHYTHM Editorial · MOTION Minimal.

**Motion contract:** CSS tokens `--ease-out-cubic`, `--ease-out-quart`, `--ease-out-expo`, `--ease-ios-sheet`; maximum 300ms for UI interactions. Hero has 0ms headline, 60ms supporting copy, 130ms interactive stage with 420ms overlapping entrances and 550ms total cascade. High-frequency keyboard navigation does not animate. Buttons 140ms with 0.97 pressed scale; popovers 180ms anchored to trigger, sheet entrance 260ms / exit 180ms, upload state changes 200ms with 6px / 4px blur triad. Reduced-motion removes spatial movement, retaining only 120ms opacity. No transition: all, scale(0), cartoony bounce or unverified animated progress.

**Financial truth:** Never let a UI animation, sample state, or decorative financial metric impersonate backend data. Keep original bank narration and exact arithmetic visible. Keep authorization, plan limits, billing/currency decisions and processing state under authoritative server control. For empty/error/password-required states use clear copy and controls, not fabricated completion.

**Optical & mobile contract:** 1px alpha hairline outlines, 16px minimum mobile inputs, 44×44px targets, 100dvh panels, mobile reflow at 375px and desktop 1440px. Numeric values use tabular digits and numeric columns align with headers. True overlays may have elevation shadows, static work surfaces must not. Retain the shared PageHeader, TableFrame, routing and existing source-evidence affordances.

**Change boundary:** V2 hero is in `app/components/HomeV2Hero.tsx` / `.module.css`; shared root tokens in `app/globals.css`, workspace-scoped tokens in `app/styles/system/shell.css`, canonical controls in `app/styles/system/components.css` and workflow surfaces in `app/styles/system/workflows.css`. `revamp-v2.css` remains a transitional route-presentation layer, not a token owner. All other routes receive measured cross-cutting presentation without changes to data authority. This is a staged implementation; visual QA and functional CI must pass before production promotion.

**Rollback:** Annotated tag `v-backup-pre-revamp` and immutable-intent branch `backup/pre-ui-motion-revamp` point to `7766d4b3c6f779f10b466f18e1ae1c23bc198191`. Never change either ref. Local rollback: `git checkout main && git reset --hard v-backup-pre-revamp`. Production redeployment requires separate Vercel action.

---

# Bankverto interface system

## Direction and reference lock

A financial workspace should make records, exceptions and source evidence easy to find. Use a cream working canvas, a cream navigation rail, graphite typography and Ember only for selection and useful emphasis. Use the current Neue Corp family throughout: Medium for ordinary UI and Ultrabold for deliberate display emphasis. The project owner confirmed direct creator permission on 2 November 2026. Preserve the current logo and favicon assets. WOFF2 files serve the UI; OTF files remain required by the Open Graph image renderer.

Primary reference: [Linear, Behind the latest design refresh](https://linear.app/now/behind-the-latest-design-refresh), March 2026. Apply its separation of location, navigation and task controls, and its restrained borders. Do not copy its product or visual identity.

Bounded secondary references: [Mercury Insights](https://mercury.com/insights) for tabular financial hierarchy; [Ramp expense management](https://ramp.com/expense-management) for nearby evidence and progressive disclosure. The Refero style service was attempted but requires a subscription; no paid service was added.

Engineering references: React Thinking in React and state preservation; installed Next.js 16 CSS, local fonts and metadata documentation; W3C WCAG 2.2, reflow and accessible tables; web.dev responsive design, container queries, CLS and reduced motion; GSAP matchMedia. The Designing in the Browser container-query episode was used as a reference, not claimed as a completed video course.

## Shared contract

- Maximum page width: 1280px. Shared edges use gutters of 32px desktop, 24px tablet and 16px phone. Reading and one-task forms have deliberately narrower internal widths.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 48, 64px. Panels use 24px desktop and 20px phone.
- Product headings: 32px desktop, 26px phone, with a functional page icon. Section headings: 18–20px. Body: 14–15px; supporting labels: 12px. Financial amounts use tabular numerals and exact decimal strings.
- Panels: 12px corners; controls: 8px. No shadows on work surfaces or overlays. Metrics form a shared strip, not floating unrelated cards.
- PageHeader owns task hierarchy. TableFrame owns accessible horizontal overflow. Existing mobile-card tables retain their semantics; the identity ledger has a purpose-built phone composition.
- Buttons have visible focus, pressed feedback, disabled and pending states. Mobile controls are at least 44px tall. Confirmation dialogs retain focus trapping, Escape and trigger restoration.
- Motion: short opacity reveals and control feedback; no financial-number animation, looping decoration or hero parallax. Reduced-motion preference disables nonessential animation.
- Brand: one rotationally balanced mark of two interlocking directional ribbons, a readable wordmark and coordinated full-color, monochrome, reversed and favicon assets.

## Route inventory and acceptance

All 56 page routes were inspected in source for the October 2026 four-skill refinement. The shared contract covers Personal finance, CA practice, client documents, review, reconciliation, reporting, billing, settings, support, admin, account entry, workspace setup, pricing and legal pages. Dynamic document routes and redirect routes retain their existing controllers. Retired CA invitation and request routes remain redirects; their features are not restored.

Acceptance targets: 320, 768, 1024, 1363 and 1920px; no page overflow, readable exact amounts, reachable actions, deliberate stacking and stable loading states. Check empty, populated, error, disabled, gated and modal states. Preserve Personal/CA scopes, protected routes, request boundaries, AI/financial separation, billing and all existing operations.

Verification records must distinguish live rendered checks from source checks. Restricted admin, paid entitlements and unavailable browser viewport controls are not represented as fully tested. No private financial data is sent to external screenshot services.

## Landing-page composition

The landing page uses a left-aligned introduction, an interactive statement example and a shared 1200px container. On phones the header contains the brand and a labelled Menu; the main account action stays in the hero. Example transactions group the date with the category and keep the amount separate. Narrow 320px rows place the amount below the identity rather than shrinking it.

Phone gutters are 20px, body copy 16px with 1.6 leading, section headings 26px and transaction names 14px. Workflow controls retain equal columns and 52px touch targets. Workspace articles stack with content-led spacing. FAQ answers use native disclosures. Footer links use 14px text and 44px targets, with a single legal-link column below 500px.

Workspace mobile typography uses 14px table values, 14px form labels and supporting metric text, and 16px inputs. Overview and analytics metrics use full-width wrapping rows below 660px, keeping labels and figures together when they fit. These layouts must preserve exact monetary values, focus and all existing record controls.

## Four-skill refinement — October 2026

Use the attached Taste, Impeccable, Better Icons and Make Interfaces Feel Better guidance across the complete route inventory, including authentication, administration and post-authentication tools. Taste's app draw selected Achromatic ledger / Open plane (seed 737537272), keeping the established palette and typeface. This is a composition reference, not a requirement to change brand color.

Canonical styles live in `app/styles/system/`; page-specific modules may refine them. Use one Lucide family for action symbols, visible labels on controls, 44px phone targets, clear focus rings, readable disabled states and 16px phone inputs. TableFrame displays its accessible scrolling cue only when a table overflows. Native disclosures retain keyboard operation. Phone filter panels keep fields mounted when folded. Cmd/Ctrl K belongs to global page search.

Keep exact amounts, source evidence, access boundaries and payment gates. Avoid decorative numbering, blur and animated financial values. The user's zero-shadow and existing-brand requirements take precedence over optional skill prescriptions. Additional stock photography, a new font and decorative animation would not help document review.

See the [archived four-skills UI review](https://github.com/formaexlabs/bankverto-web/blob/fdf2a74f1cea95bc97f3d7e983fc0728ec70fd1b/docs/records/design/four-skills-ui-review.md) for route coverage, findings and verification limits. Layout snapshots are an aid to responsive inspection; they do not establish device, browser or role coverage.

## Composition redesign following direct user feedback

A minor typography pass was insufficient. The interface now uses a cream navigation rail, warm working canvas and discrete white task surfaces. Page headers pair a meaningful icon with a title and concise description. Phone navigation has three primary workspace destinations and a Menu control in a safe-area-aware bottom dock. The full navigation, active-state routing, access boundaries and keyboard handling remain available.

The uploader uses a visual intake panel and a separate supported-format guide. Retention and provider-processing details live at the linked Privacy Policy section, rather than a paragraph below the drop area. The versioned upload acknowledgement and server policy checks remain in place. Mobile record cards prioritise name, amount, category and action; secondary evidence stays available through existing disclosures. Routine repeated status labels are suppressed on phones, while review warnings stay visible.

Public/auth pages use the same surface language. The public example contains a small cash-flow graphic computed from its four labelled sample transactions. Legal pages have a section index, collapsed by default on phones. No stock photography, fictitious customer figures, new font, shadows or animation dependency is introduced.


## Cream theme and converter-page reference

The user rejected the black surfaces in the homepage preview, workspace picker, Personal navigation and CA navigation. Use Limestone cream (`--cream`) and a slightly deeper warm panel (`--cream-panel`) for these surfaces, with dark readable text and Ember selection. The same applies to account entry and mobile menus. Preserve the logo, current licensed typeface, zero shadows, phone dock and readable record cards.

The homepage follows the supplied Affinda bank-statement converter page’s observed desktop/mobile structure: large split hero with a conversion-entry panel, alternating preview/explanation rows, a warm practice section, workspace choices, a side-by-side FAQ and closing action. Use Bankverto’s own copy, existing sample transactions, supported capabilities and real account/upload destinations. Do not copy Affinda’s certification, accuracy, language, integration or free-trial claims. Authentication remains necessary to upload.

Remove the two annotated uploader texts and centre its processing action. The actual Privacy Policy remains linked through the persistent footer. Preserve the versioned server processing acknowledgement. CA navigation keeps Overview, Clients, Statements and Review visible; specialist routes remain in one route-aware More tools section, with shorter everyday labels. The overview leads with uploading and clients, while technical tools remain available on their dedicated pages.


## Header and footer follow-up

Restore the inset homepage header with centred desktop navigation, the original account button and labelled phone Menu. The body keeps its approved converter-page composition. The shared public footer follows the reference's two overlapping callouts, separate brand panel, three navigation columns, legal bar and oversized muted wordmark in Bankverto cream. On phones, callouts stack and navigation groups use native disclosures. Keep all real legal links and the compact protected-workspace footer.


## Launch fixes — October 24, 2026

Keep scope to fixes and acceptance of existing features. The CA navigation offers its existing Upload statement destination on every CA route once membership is resolved, retaining workspace and client scope. Personal upload placement stays unchanged. The public footer brand panel contains only the centred logo and wordmark.

Policy pages share one canonical reading contract in system/public.css: inset document padding, a stacked directory introduction, readable 16px body copy, a single-column provider list and a mobile section index below 1024px. Phone headers stack their symbol above the title. Remove superseded policy overrides instead of layering contradictory card widths and padding. Policy wording, acceptance versions and server checks stay unchanged.


## 2026-11-24 consolidation pass

Root semantic colors, editorial aliases, feedback duration and press scale have one shared owner (`app/globals.css`). The shell owns workspace surfaces and radii. Keep button feedback consistent with `--motion-feedback`, `--press-scale` and the existing reduced-motion rule. Upload intake geometry and format-guide surfaces belong to `system/workflows.css`; do not add competing broad upload selectors to the revamp layer. Keep native focus indicators and 44px policy navigation targets. Do not migrate the remaining cascade wholesale until preview tests confirm route-specific behavior. Astryx is not installed; an isolated compatibility pilot must verify React 19, CSS scope, CSP, accessibility and build output before production integration.

## Staging and remaining verification

The preview at commit `07c7cd3d68ff` passed prebuild, lint and Next compilation but returned HTTP 500 before rendering because the Supabase URL was absent from Preview. The production-only variables must not be duplicated wholesale. A data-empty Supabase branch was considered and explicitly declined; the no-cost design preview below is the approved alternative. Schema, storage policies and authenticated flows require separate authorized verification. Keep production checkout, provider, mail, cron and service-role secrets out of Preview. Use synthetic fixtures and only isolated test accounts; no customer data. Never promote a preview built with staging credentials. Deploy main with its production configuration only after fresh build and runtime acceptance.

The next motion pass removes blur from state entrances, disables their animation under reduced-motion preference, and routes public journey feedback and duration through canonical tokens. A full browser-based accessibility and viewport audit remains outstanding; source contracts do not prove rendered layout.

### No-cost preview decision

The paid Supabase branch was declined and must not be created. Use a branch-scoped Vercel Preview flag `BANKVERTO_DESIGN_PREVIEW=1` only with no database credentials. The proxy allows exact public GET/HEAD routes, sets noindex/no-store and a nonce CSP without third-party connections or form submission, and denies all protected, API, machine and mutation requests. Pricing renders an unavailable catalog rather than synthetic commercial claims. A production flag is ignored and the original authentication and provider policy remains in force. This mode enables public presentation QA, not authenticated workspace or payment end-to-end testing; synthetic local fixtures and a production-configured, separately verified release are still required.

### Public route verification and isolated Astryx experiment

At preview commit `798ba2a6b0e2`, all 18 allowlisted public pages plus robots and sitemap returned HTTP 200. Dashboard and processing readiness returned the expected 503, and all sampled responses retained noindex, no-store and strict preview CSP. This is HTTP verification, not a rendered viewport audit. The separate Git branch `experiment/astryx-component-pilot-2026-11-24` contains the standalone React 19/Next pilot with Astryx packages pinned, synthetic records and local review state. It is not merged or deployed; dependency resolution was blocked by registry DNS in the execution environment, so lockfile, build and CSP checks are pending. The release branch retains its current dependencies. Feature headline sizing now precedes mobile overrides; public workspace disclosure uses the shared overlay duration, no blur, no shadow and no animation under reduced motion; homepage actions share press scale and minimum touch targets.

## Verified browser baseline and workspace hardening — 2026-11-24

Release commit `738bf0f63e40` passed the full application prebuild and compilation. Isolated QA commit `1e48531586e3` reported 144/144 public route/viewport checks and 5/5 Astryx pilot checks, including keyboard interaction, responsive overflow and CSP. This supersedes the earlier npm/Chromium blocker notes. It is automated browser coverage, not screenshot review or live authenticated E2E. Keep Astryx isolated until a specific production use case justifies the extra beta dependency. The current global cascade is intentionally preserved pending measured workspace checks; canonical tokens, shared shell, workflow and responsive owners are documented above. Directory pages now validate returned records, capacities and CA workspace scope before presenting them as verified. An empty successful read is different from malformed data. Existing server authentication, RLS and plan checks remain unchanged.

## Final targeted upload stylesheet ownership

Consolidate upload intake spacing, focus, batch stage presentation and reduced-motion behavior in `system/workflows.css`, and the existing 920px/660px responsive rules in `system/responsive.css`. Remove the competing upload-specific overrides from `revamp-v2.css`, retaining shared animation keyframes and the global stylesheet order. Preserve the previous 16px intake gap, 246px mobile dropzone minimum and 14px mobile radius. No upload, processing, auth or billing behavior is changed by this CSS move. Source ownership contracts and a computed-style comparison against the prior verified revision guard the transfer. This is targeted consolidation, not a wholesale rewrite of every legacy stylesheet.

The synthetic workspace verification at `01206e79cb02` passed 15/15 real-component UI scenarios at 320, 768 and 1440px. The application revision `8796b9f99fb7` is READY. Live authenticated testing remains distinct from fixture checks; never represent synthetic data as customer data or disable access control to test a preview.


---

# Bankverto premium frontend rebuild — design and delivery contract

Date: 2026-11-23. Status: implementation blueprint; not proof of release or visual QA.

## Source and authority

This plan follows the accessible Gemini conversation **“Crafting a Premium SaaS Website”** and the design references requested on 2026-11-23. Its recommendations are design direction, not verified statements about live features. The source itself explicitly says Gemini could inspect only the uploaded ZIP tree, not source contents. Here the current `formaexlabs/bankverto-web` main branch was inspected.

**Precedence:** live repo/business rules and backend authority > security/privacy/legal truth > actual accessibility and usability > aesthetic references. Retain existing Bankverto logo, marks, licensed Neue Corp font files, workspace scopes, payment/auth/security paths and accurate statement evidence. Do not copy proprietary competitor UI.

## Findings in the current repo

- The root `app/layout.tsx` imports more than thirty CSS files; `app/globals.css`, `app/styles/system/*.css`, `app/styles/revamp-v2.css`, responsive patches and route modules overlap. Stop appending independent global "polish" layers. Make the system files canonical, and migrate route-specific overrides one family at a time, removing superseded declarations only after comparison at all breakpoints.
- The former design-system document disagreed with this active baseline on colors, widths, font assumptions, and radii. This contract uses the **active direction above**. Retire contradictory declarations after migration.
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
