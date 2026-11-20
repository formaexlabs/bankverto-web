# Layout alignment — 8 October 2026

This pass refines the existing visual system across the 49-route inventory in `visual-system-2026-10-08.md`.

- Shared page gutters: 40px desktop, 24px intermediate and 16px phone. Content, breadcrumbs and footer share the same bounded frame.
- Stable scrollbar space prevents content width changes between short and long pages. Heading transitions fade without translating the alignment edges.
- Workspace headers have a consistent desktop minimum height, while long titles and phone layouts can expand naturally. The redundant Overview workspace label is removed because the navigation and breadcrumb already identify Personal finance.
- Equal columns for paired forms/help, CA overview, budgets, rules and public editorial sections. Repeated summary and comparison cards stretch consistently within each row.
- Upload, account/access and Settings panels no longer stop at unrelated inherited width caps. Settings retains a deliberate label column and full-width control column.
- Shared 24px panel/grid gaps and 28px panel padding scale down on phones. Date fields, search filters and financial columns keep their functional hierarchy and exact values.
- Five-plan desktop grids center their final pair. Public auth columns and footer columns are balanced. The home example uses the same gutters and a straight, bounded panel.

Validation: all 15 regression suites, typecheck and lint (zero errors; existing warnings) pass. Production build and rendered preview/production outcomes are tracked in the pull request. Changes are presentation-only; processing, database permissions, billing and financial behavior are untouched.

The current browser exposes a desktop viewport. Responsive behavior is source-reviewed; phone/tablet screenshots are not claimed. Paid-only and global-admin content uses the shared styles but is not accessible to the signed-in free-workspace QA session.
