# Oxfords whole-app review, 23 October 2026

This extends the earlier homepage/policy/shared-style pass to every one of the 56 page route modules. **Source coverage is not the same as rendered acceptance for every role, device and state.** The final PR records the exact build and browser observations. No real purchase, refund, deletion, password change or binding acceptance was performed for this UI review.

The attached Oxfords skill was applied with its app UI, forms/states, palette, slop-floor, motion and review references. Existing licensed Plus Jakarta Sans and Ember remain the project identity, on white/neutral surfaces. Existing brand rules take precedence over replacing the font or adding a new icon dependency. Zero shadows applies to all bundled page and dialog styles, including public/auth pages.

## Route-by-route source decisions

| Route | Review/change |
| --- | --- |
| `/accounts/[id]` | Removed redundant heading kicker; ruled activity strip and aligned numeric columns. |
| `/accounts` | Searchable directory, disclosed account creation and secondary operations; existing limits/errors preserved. |
| `/admin/coverage` | Removed heading kicker; ruled summary, numeric columns, explicit unavailable state. |
| `/admin/diagnostics` | Shared typography/focus/zero shadows; monitoring, benchmark and activation controls remain role restricted. |
| `/admin` | Four primary totals; secondary document outcomes disclosed; sole-admin boundary preserved. |
| `/analytics` | Four main figures; secondary estimates disclosed; monthly plot keyboard-focusable with exact data table. |
| `/assistant` | Persistent question/date labels, separate optional AI choice, response/error feedback; shared surfaces. |
| `/billing` | Ruled usage strip, aligned exact payment amounts; existing subscription-currency/cancellation behavior preserved. |
| `/billing/upgrade` | Shared PricingCheckout: automatic catalogue-backed currency, no manual picker or stored override. |
| `/budgets` | Persistent creation labels, numeric columns, progress words/values, existing confirmation and plan limits. |
| `/ca/audit` | Query-specific no-results recovery; source event history and manager boundaries preserved. |
| `/ca/billing` | Ruled usage strip and numeric payment columns; selected workspace/owner boundaries preserved. |
| `/ca/billing/upgrade` | Shared PricingCheckout; locked CA workspace/family and existing purchase permissions preserved. |
| `/ca/clients` | Search with clear recovery; secondary destructive action disclosed; existing named confirmation retained. |
| `/ca/documents/[id]` | Uses shared StatementDetail; removes redundant scope kicker while preserving CA/client access controls. |
| `/ca/documents` | Client filter, source document links and numeric pages; existing shared-client/delete boundaries preserved. |
| `/ca/invite/accept` | Retired route renders not-found through existing retired-feature-page; no feature restored. |
| `/ca/invites` | Retired route renders not-found; no feature restored. |
| `/ca/invoices` | Existing persistent form labels, status/filter, exact match evidence and responsive detail view; zero shadows. |
| `/ca/ledger` | Three-field creation disclosed and full-width; search recovery, edit primary and secondary deletion disclosure. |
| `/ca` | Existing four-value workload strip and attention/recent records; shared zero shadows and numeric columns. |
| `/ca/portal` | Existing client-scoped, sorted/paginated document list and gated/error states; shared surfaces and numeric rules. |
| `/ca/reconciliation` | Neutral full-row selection replaces colored rail; existing named resolution feedback and workspace scope. |
| `/ca/reports` | Four-value strip; secondary quality context; read failures shown as unavailable rather than zero/empty success. |
| `/ca/requests` | Retired route renders not-found; no feature restored. |
| `/ca/review` | Evidence inspection remains primary; numeric amount column; existing accessible review dialog and source links. |
| `/ca/rules` | Removed decorative empty-state number; Edit primary, enable/delete disclosed; preview and confirmations preserved. |
| `/ca/settings` | Removed redundant scope kicker; identity and named destructive confirmation stay separate; zero shadows. |
| `/ca/support` | Uses shared participant-scoped SupportClient; no separate competing visual system. |
| `/ca/upload` | Uses shared upload controls and persistent client selection; no duplicate upload implementation. |
| `/contact` | Dedicated public support/billing/privacy channels; shared legal layout and zero shadows. |
| `/cookies` | Existing factual necessary-storage disclosure; no invented optional-cookie control. |
| `/dashboard` | Existing compact four-value strip, immediate upload and live recent statements; shared component refinements. |
| `/eula` | Redirects to the single authoritative Terms licence anchor; no competing licence text. |
| `/forgot-password` | Existing labelled recovery form, retained input, busy feedback, safe generic recovery result; shared surfaces. |
| `/login` | Shared AuthForm: plain task copy, unnumbered workflow and zero shadows; sign-in behavior preserved. |
| `/merchant-memory` | Search/clear recovery for saved corrections; edit visible and delete disclosed; existing update/undo boundaries. |
| `/` | Existing interactive statement example and public layout; shared zero-shadow rule retained. |
| `/policies` | Existing policy directory uses one heading and authoritative links; shared legal layout. |
| `/pricing` | Automatic catalogue-backed local billing currency; exact prices and available products; no currency selector. |
| `/privacy` | Dedicated purposes/retention/rights content and anchors; current policy revision retained. |
| `/refunds` | Dedicated cancellation/withdrawal/refund information; no implied waiver or false automated refund promise. |
| `/reports` | Ruled financial summary, numeric report columns, existing date/currency filters and source-quality context. |
| `/reset-password` | Added busy and success semantics; labelled fields and existing expired-session recovery preserved. |
| `/settings` | Existing task-focused security/billing/support sections and labelled forms; shared zero shadows. |
| `/signup` | Shared AuthForm; existing unbundled policy/adult choices and server validation retained. |
| `/statements/[id]` | Removed redundant scope kicker; source evidence, filters, review/export and recovery controllers retained. |
| `/statements` | Existing filename search and clear action; numeric columns, scoped deletion and processing status preserved. |
| `/subprocessors` | Existing factual provider directory; no unexecuted agreement or India-only geography assertion. |
| `/subscriptions` | Ruled detection summary; numeric recurring-payment columns and existing date/plan context. |
| `/support` | Existing account-independent public contact or participant-scoped authenticated tickets, clear status/receipt actions. |
| `/terms` | Existing versioned software licence and service terms; shared legal reading/navigation layout. |
| `/transactions` | Persistent minimum/maximum labels; search/date/currency/review filters and numeric columns; scopes unchanged. |
| `/upload` | Existing labelled file/account/password controls, notices, per-file progress and recovery; shared zero shadows. |
| `/workspaces/new` | Existing labelled practice-name form, retained error input and back route; no automatic workspace creation. |
| `/workspaces` | Existing Personal/CA choice and failed-load states; established identity, typography and zero shadows. |

## Shared states and interaction review

- PageHeader, AppNav, responsive shell, native form controls, TableFrame, AccessPanel, route skeletons/error/not-found, command search and confirmation dialogs supply shared behavior. Existing current-location navigation, labelled form fields, status/retry messages, readonly/plan/role states and deletion confirmations were retained.
- RowActions uses native details/summary, ordinary Tab order and Escape returning focus to the trigger. A portalled confirmation owns its own Escape handling; the disclosure must not intercept it. It opens in document flow so a table scroll region cannot clip a popup.
- Financial amount and count headers are explicit numeric columns. Date/status/text columns no longer inherit an unconditional right alignment merely because they happen to be last. Existing phone stacked rows and 16px inputs/44px targets remain.
- Missing values are not recast as invented zeroes. The CA report distinguishes unavailable count/activity reads from real zero/empty data. Search-empty accounts/clients/corrections quote the query and offer clear recovery.
- Routine feedback remains short; no page-arrival choreography was introduced. Reduced-motion controls remain in the shared stylesheet. No new package, authentication path, financial calculation, data retention or schema migration was introduced.
- Review of the React checklist: no new data-fetch waterfall or server-secret prop; derived search results are computed during render; row disclosure needs only a ref, with no per-row document event listener. Existing initial-load effects and full-page checkout recovery navigation are not rewritten as part of this bounded interface pass.

## Verification and limits

Local prebuild, TypeScript and relevant currency/workspace, ledger, client deletion, navigation and mobile contracts passed on the initial code revision. The final follow-up is checked by TypeScript, affected contracts and the exact pinned Vercel build. Focused ESLint found no errors and six existing initial-load-effect/navigation warnings. No unrelated OCR/load or real-payment test was repeated.

The first preview build passed on commit `a5411028bf8899c9e1021e8e2ae3308767a7def1`. Its public pricing page was visibly checked after automatic currency loading: INR selected without a picker, exact prices, public navigation and preview paid-checkout gate intact. The Chrome authenticated session was available for the initial Personal/CA desktop inspection, then the originating browser context became unavailable when the chat resumed. A replacement public browser does not inherit that authenticated session or the earlier viewport controls. Final authenticated phone/role visual acceptance is therefore not asserted by this source review. Public render observations and any further authenticated checks belong in the PR.

The three legal/operating items in the screenshot are advanced in `global-operations-records-2026-10-23.md`; they are not marked completed where actual agreements, facts, owners or delivered workflows are missing. Currency geolocation never determines tax residence or legal rights.

## Checker exceptions

The exact final count is recorded below after running the attached checker. The warning decisions in `oxfords-review-2026-10-23.md` continue to apply: missing-value em dashes and actual encrypted-PDF wording preserve semantics; responsive/component files legitimately contain multiple sizes; reduced motion is supplied globally; the bar-height finding is a cross-rule false match. The additional component type-size warning reflects the shared summary/disclosure tiers across breakpoints, not sub-11px text. A checker is a heuristic, not an AI-authorship or accessibility certificate.

Final attached-checker result: **202 files, 0 failures, 65 warnings**. Every warning category is covered by the decisions above and the prior file-by-file exception table.
