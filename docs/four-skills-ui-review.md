# Four-skill interface review — 23 October 2026

## Scope and direction

All 56 `page.tsx` routes were reviewed in source, along with their shared shells, page controllers, loading/error boundaries and interactive components. Coverage includes public, auth, Personal, CA and administrator pages. Shared styles apply to every eligible route; a route does not need a separate CSS override to receive the system improvements. Retired routes retain their redirects.

The four user-provided archives were read directly, without installing their bundled software into the application:

- **Taste:** app-specific financial workspace direction; Achromatic ledger / Open plane, seed 737537272, retaining palette and typography. Removed decorative workflow indices and normalized rank numbers. Its static source scanner was run.
- **Impeccable:** audit, adapt, polish and craft-floor checks applied to page hierarchy, responsive density, focus, forms and progressive disclosure. Its context launcher timed out; existing project context was read directly instead.
- **Better Icons:** one Lucide family, decorative SVGs, visible control labels and consistent action sizing. Registry version 1.0.4 was available; Iconify search/retrieval timed out. Existing installed `lucide-react` definitions supply the icons; no icon retrieval success is claimed and no new dependency was added.
- **Make Interfaces Feel Better:** typography, surfaces, icon alignment, short control feedback and performance guidance applied below. No decorative animation or extra font payload was introduced.

## Findings and implementation

| Area | Finding | Implemented change |
| --- | --- | --- |
| Typography | Dense controls and small secondary text reduced readability | Shared 14px form labels/body values, 16px phone inputs, calmer heading sizes and spacing |
| Typography | Invoice screens used a separate tiny, tracked monospace vocabulary | Sentence-case labels, readable sans-serif values, tabular exact monetary figures |
| Surfaces | Blur and inconsistent disabled states obscured hierarchy | Flat overlays, explicit readable disabled colors and shared focus treatment; zero shadows retained |
| Layout | Long filter forms delayed mobile records | Foldable phone filters with mounted fields and applied-state label; desktop fields remain visible |
| Layout | Phone legal navigation and invoice facts crowded narrow widths | Wrapping navigation, single-column invoice facts and clear touch targets |
| Navigation | Transaction search and global page search both intercepted Cmd/Ctrl K | Global page search owns the shortcut; transaction search keeps its visible input |
| Icons | Unicode arrows/menu symbols mixed with SVGs | Shared decorative Lucide ActionIcon; text labels retained |
| Interaction | Disclosures used inconsistent plus/minus decoration | Consistent chevrons with expanded-state rotation and reduced-motion support |
| Interaction | Password visibility lacked explicit state relationship | Eye icon plus Show/Hide text, `aria-controls`, `aria-pressed` and larger target |
| Tables | Hidden scroll hints reserved empty space under tables | Hint displays only on actual overflow and describes the keyboard-scroll region |
| Admin | Failed request loading could look like an empty inbox | Distinct unavailable alert; conversation-loading status and busy state |
| Motion | Control feedback and reduced-motion handling varied | Short press feedback; reduced-motion exceptions retained, no amount animation |
| Performance | Additional design tooling could add runtime cost | Reused installed icons; no new app package, font, image or animation dependency |

## Considered and rejected

- Shadows, stock photography, a new font and a decorative motion quota do not serve this financial review workflow. Existing-brand and zero-shadow user requirements take precedence.
- Table borders and source-code monospace remain where they express records or literal evidence. The app-specific Taste rules permit quiet table/panel separators.
- `client@example.com` is an optional email input example, not a fabricated customer record. The scanner's placeholder-data failure is a documented false positive.
- “Unlock” remains for password-protected PDFs because it accurately names the action. Financial em dashes represent missing values. Genuine metric labels are not removed merely because legacy CSS calls them `eyebrow`.
- No changes to permissions, currencies, pricing, payment activation, legal statements, source processing, database schema or financial records were needed.

## Verification

TypeScript and focused ESLint completed (zero errors; ten existing hook/navigation warnings). Relevant navigation, mobile-layout contract, public-copy integrity and support-inbox status checks pass. Taste scanned 272 source files: one false-positive failure (the email example) and advisory legacy-label/code/neutral-backdrop warnings, reviewed above. Preview verification and authoritative deployment build results are recorded below. Production observations are tracked in PR #159.

The extension browser was unavailable in this context, so the supported cloud browser is used. It has no viewport-resize capability. Temporary preview-only iframe snapshots use rendered UI and actual styles at selected CSS viewport widths; app scripts and submissions are disabled, and private snapshots remain only in browser memory. Live hydrated interaction checks are separate. This does not establish physical-device, Android text-scaling, all-role, assistive-technology or cross-browser certification. No screenshot service receives private financial records.

## Route coverage

| Route | Source / design coverage |
| --- | --- |
| `/accounts/[id]` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/accounts` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/admin/coverage` | Admin shell, readable metrics/tables/forms and support states |
| `/admin/diagnostics` | Admin shell, readable metrics/tables/forms and support states |
| `/admin` | Admin shell, readable metrics/tables/forms and support states |
| `/analytics` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/assistant` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/billing` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/billing/upgrade` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/budgets` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/audit` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/billing` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/billing/upgrade` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/clients` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/documents/[id]` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/documents` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/invite/accept` | Redirect preserved; destination uses the shared system |
| `/ca/invites` | Redirect preserved; destination uses the shared system |
| `/ca/invoices` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/ledger` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/portal` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/reconciliation` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/reports` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/requests` | Redirect preserved; destination uses the shared system |
| `/ca/review` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/rules` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/settings` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/support` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/ca/upload` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/contact` | Public/reading layout, navigation, type and touch targets |
| `/cookies` | Public/reading layout, navigation, type and touch targets |
| `/dashboard` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/eula` | Redirect preserved; destination uses the shared system |
| `/forgot-password` | Auth/recovery layout, forms, labels, focus and phone reflow |
| `/login` | Auth/recovery layout, forms, labels, focus and phone reflow |
| `/merchant-memory` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/` | Public/reading layout, navigation, type and touch targets |
| `/policies` | Public/reading layout, navigation, type and touch targets |
| `/pricing` | Public/reading layout, navigation, type and touch targets |
| `/privacy` | Public/reading layout, navigation, type and touch targets |
| `/refunds` | Public/reading layout, navigation, type and touch targets |
| `/reports` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/reset-password` | Auth/recovery layout, forms, labels, focus and phone reflow |
| `/settings` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/signup` | Auth/recovery layout, forms, labels, focus and phone reflow |
| `/statements/[id]` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/statements` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/subprocessors` | Public/reading layout, navigation, type and touch targets |
| `/subscriptions` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/support` | Public/reading layout, navigation, type and touch targets |
| `/terms` | Public/reading layout, navigation, type and touch targets |
| `/transactions` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/upload` | Personal/CA shell, headings, forms, records, responsive layouts and controls |
| `/workspaces/new` | Workspace entry/setup layout and shared controls |
| `/workspaces` | Workspace entry/setup layout and shared controls |

## Release evidence

Preview deployment `dpl_BVkKbfVppaCQjvotfnEmxCLAUhgU` (commit `77efd1d25d1fa336b530349f0ee148e10da59196`) completed the required prebuild suite and Next.js 16.4.1 production build. Three earlier previews stopped on isolated test-loader imports; the loaders now resolve the shared icon/filter components without weakening any assertions. Local required prebuild stages also completed after those repairs.

Rendered public/auth checks covered `/`, `/pricing`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/privacy`, `/terms`, `/refunds`, `/cookies`, `/contact`, `/subprocessors`, `/support` and `/policies`; `/eula` correctly redirected to the software-licence section. Each snapshot was measured at 320, 390, 430, 768, 1024 and 1440 CSS pixels, without page-level horizontal overflow. The browser's reserved scrollbar makes usable content widths 10px narrower. Password visibility toggled its input type and pressed state; required-consent signup stayed disabled. Native FAQ expansion exposed its answer.

The temporary responsive-review HTML is removed from this production change. Its immutable preview remains available during post-release layout review. The snapshots contain rendered markup and inline copies of actual styles; scripts and form submissions are disabled. This is a CSS layout check, not proof of hydrated mobile interactions.

Signed-in production observations and final deployment identity are recorded in [PR #159](https://github.com/formaexlabs/bankverto-web/pull/159). Physical-device, non-owner role and cross-browser acceptance are not implied by this review.
