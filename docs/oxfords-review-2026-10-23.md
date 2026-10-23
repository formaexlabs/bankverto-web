# Interface refinement, 23 October 2026

Applied the attached Oxfords interface and No AI Slop writing skills to the existing Bankverto identity. Existing licensed Plus Jakarta Sans remains because changing the established family is not needed to make records easier to scan; Ember remains the brand accent. White/neutral page and navigation surfaces replace warm tints. No new font, icon library or animation dependency was added.

## Findings and fixes

| Finding | Change | Purpose |
| --- | --- | --- |
| Statement example below the first screen | Desktop hero places the interactive, explicitly labelled example beside the concise introduction | Show what the product does without invented customer proof |
| India-only introduction and obsolete upload list | Describe Personal/CA workspaces and current defined native formats | Match the shipped capabilities without claiming every bank is verified |
| Repeated section kickers, numbers and closing slogan | Remove decorative labels and redundant closing section | Let each section's actual content establish hierarchy |
| Warm page, tiny metadata and decorative rails | Neutral tokens, 11px minimum metadata, fill selection, aligned policy facts | Improve legibility and scanning across shared surfaces |
| Product mount/scroll reveals and hover movement | Remove WorkspaceMotion, home observers, page-arrival and hover lifts | Keep content available immediately; retain short interaction feedback |
| Policy index navigation | Use App Router links for hash targets and immediate anchor scrolling | Preserve route history and make long policy jumps predictable |
| Long legal text with repeated processing internals | Separate provider list, anchor index, purpose/retention facts and clear regional requests | Make information and rights easier to find on dedicated pages |

The checker initially reported 13 failures and 79 warnings across 200 files. After fixes it reports **0 failures and 66 warnings** across 201 files. This is a source heuristic, not an AI-authorship detector or a complete accessibility audit. Each remaining warning is accounted for below; rendered observations belong in the release PR.

## Remaining warning decisions

| File | Warning | Decision |
| --- | --- | --- |
| `app/admin/AiBenchmark.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/admin/diagnostics/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/admin/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/billing/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/audit/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/billing/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/clients/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/documents/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/invoices/invoices.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/ca/invoices/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/ledger/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/page.tsx` | buzzword | Unlock refers to opening an encrypted PDF using its password, not a marketing promise. |
| `app/ca/portal/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/reconciliation/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/reports/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/ca/review/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/components/AccountingExport.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/components/HomeExperience.module.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/dashboard/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/globals.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/globals.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/layout.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/opengraph-image.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/statements/[id]/StatementDetail.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/statements/[id]/StatementProcessing.tsx` | buzzword | Unlock refers to opening an encrypted PDF using its password, not a marketing promise. |
| `app/statements/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/styles/ca-workflows.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/product-core-1.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/product-core-3.css` | layout-transition | Only opacity is transitioned in the cash-flow rule; the adjacent declaration sets a static data-derived bar height (checker cross-rule match). |
| `app/styles/product-core-3.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/responsive-660.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/styles/responsive-920.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/route-refinements.css` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/styles/route-refinements.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/route-refinements.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/styles/statement-footer.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/system/components.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/system/public.css` | no-reduced-motion | Shared global reduced-motion rules are in app/styles/typography-motion.css and responsive styles; checker inspects each file alone. |
| `app/styles/system/public.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/styles/system/responsive.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/styles/system/workflows.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/styles/workspace-design.css` | many-sizes | File spans several components or responsive breakpoints; reading text is 16px and metadata is at least 11px, with distinct data/display roles. |
| `app/transactions/TransactionTable.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |
| `app/transactions/page.tsx` | em-dash | Missing-value/table placeholders or punctuation in metadata/CSS, not promotional prose; preserved to avoid changing data semantics. |

## Done gate and limits

Existing native buttons, labelled inputs, confirmation dialogs, error/retry paths, disabled states and focus behavior remain. The homepage selectors retain aria-pressed and live details; legal navigation uses ordinary anchor links, does not need script and changes no records. Policy pages use one heading and responsive fact rows. No optional tracking or advertising toggle was invented. Financial calculations and workspace authorization were not changed.

Review browser output at desktop and phone widths, test the sample selectors and policy index, and verify current policy dates/links. This pass does not certify every authenticated state, screen reader, real device, bank layout or provider agreement. Native data placeholders, actual encrypted-PDF wording and responsive type sizes are deliberate rather than hidden to game the checker.
