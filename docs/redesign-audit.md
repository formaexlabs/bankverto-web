# Bankverto frontend redesign audit

## Preserved product behavior

The redesign is presentation-only. Existing authentication, Supabase ownership checks, CA workspace membership/role checks, processing dispatch, upload resumption, transaction persistence, billing actions, payment-provider integration, exports, route semantics and server/client boundaries are intentionally unchanged.

## Route and surface map reviewed

- Public: home, pricing, login, signup, password recovery/reset, privacy, terms, cookies.
- Workspace entry: workspace picker and CA workspace creation.
- Personal: overview, upload, statements, statement detail/processing, transactions, accounts, budgets, subscriptions, analytics, reports, Money Assistant, merchant memory, settings, billing and support.
- CA/practice: overview, clients, documents, review queue, reconciliation, requests, team, invites, rules, ledger mapping, audit, reports, portal, billing/usage and client upload.
- Operations: admin/support inbox.
- Shared: persistent navigation, route progress, loading skeletons, footer, brand, status treatments, exports, processing status, empty/error states, tables and filters.

## Main inconsistencies found before implementation

1. `app/globals.css` contained multiple successive redesign systems with duplicated `:root`, brand, navigation, page-heading, card and responsive rules. Later blocks changed the visual language again instead of consolidating earlier styles.
2. The latest layer leaned heavily into an all-caps condensed/brutalist reference treatment, which conflicted with Bankverto's denser financial workflows and with the redesign brief's restrained editorial direction.
3. Brand assets existed in several stale variants (`bankverto-mark-v3.svg` and PNG favicons) while the React mark had a separate geometry and palette treatment.
4. Shared surfaces used several competing radius, accent and spacing systems. Route-specific UI often looked like a different product depending on which override block won the cascade.
5. Data pages needed a stronger distinction between evidence, editable interpretation, categorical status and monetary values; mobile overflow needed to remain contained within the table/work area.
6. Footer copy included operational/compliance-style claims that were not necessary to the product navigation and were better replaced with factual product/legal links.

## Implementation decisions

- One light-first warm-paper system across marketing and product surfaces.
- Graphite hierarchy with a single rust/ember brand accent and separate semantic status colors.
- Medium-weight editorial headings rather than condensed uppercase display type in dense workflows.
- Tabular numerals and mono metadata for evidence, dates, amounts and operational labels.
- Restrained asymmetric working-card radius as a recurring Bankverto signature; buttons and controls stay tighter and more precise.
- No ordinary card shadows; hierarchy comes from surface contrast, whitespace and hairlines.
- Global route progress remains non-blocking; route skeletons match page geometry.
- Existing GSAP remains limited to the public home composition and is disabled under reduced-motion preference.
