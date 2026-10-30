# CSS conflict inventory (before changes)

The JSON companion lists every selector, declaration, source line and enclosing condition.

| Family | Files | Rule count |
| --- | --- | --- |
| `.btn` | `app/globals.css`, `app/styles/marketing-auth.css`, `app/styles/product-core-1.css`, `app/styles/product-core-2.css`, `app/styles/ca-workflows.css`, `app/styles/responsive-660.css`, `app/styles/responsive-global.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/ca-workspace-layout.css`, `app/styles/review-planning.css`, `app/styles/workspace-clarity.css`, `app/styles/workspace-design.css`, `app/styles/system/components.css`, `app/styles/system/workflows.css`, `app/styles/system/public.css`, `app/styles/system/responsive.css`, `app/styles/mobile-ledger.css` | 128 |
| `.card` | `app/globals.css`, `app/styles/product-core-3.css`, `app/styles/ca-workflows.css`, `app/styles/responsive-660.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/ca-workspace-layout.css`, `app/styles/review-planning.css`, `app/styles/workspace-design.css`, `app/styles/system/components.css`, `app/styles/system/workflows.css`, `app/styles/system/public.css`, `app/styles/system/responsive.css` | 67 |
| `.auth-` | `app/globals.css`, `app/styles/marketing-auth.css`, `app/styles/responsive-920.css`, `app/styles/responsive-660.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/workspace-design.css`, `app/styles/system/workflows.css`, `app/styles/system/public.css`, `app/styles/system/responsive.css` | 130 |
| `.identity-ledger` | `app/styles/product-core-2.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/workspace-design.css`, `app/styles/system/components.css`, `app/styles/system/responsive.css` | 67 |
| `.mobile-card-table` | `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/ca-workspace-layout.css`, `app/styles/workspace-design.css`, `app/styles/system/public.css`, `app/styles/system/responsive.css`, `app/styles/mobile-ledger.css` | 102 |
| `.app-nav-` | `app/globals.css`, `app/styles/responsive-1180.css`, `app/styles/responsive-920.css`, `app/styles/responsive-660.css`, `app/styles/responsive-global.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/workspace-clarity.css`, `app/styles/workspace-design.css`, `app/styles/system/shell.css`, `app/styles/system/responsive.css` | 81 |
| `.section-head` | `app/globals.css`, `app/styles/product-core-1.css`, `app/styles/responsive-920.css`, `app/styles/responsive-660.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/ca-workspace-layout.css`, `app/styles/workspace-design.css`, `app/styles/system/components.css`, `app/styles/system/workflows.css`, `app/styles/system/responsive.css` | 52 |
| `.table-wrap` | `app/globals.css`, `app/styles/route-refinements.css`, `app/styles/mobile-hardening.css`, `app/styles/typography-motion.css`, `app/styles/ca-workspace-layout.css`, `app/styles/workspace-design.css`, `app/styles/system/components.css`, `app/styles/system/public.css` | 11 |

Total !important declarations: 75.

## Existing width conditions

- 480px: 7 rules; app/styles/mobile-hardening.css, app/styles/system/public.css, app/styles/system/responsive.css
- 660px: 56 rules; app/globals.css, app/styles/product-core-1.css, app/styles/responsive-660.css, app/styles/route-refinements.css, app/styles/mobile-hardening.css, app/styles/typography-motion.css, app/styles/ca-workspace-layout.css, app/styles/review-planning.css, app/styles/workspace-clarity.css, app/styles/workspace-design.css, app/styles/system/components.css, app/styles/system/workflows.css, app/styles/system/public.css, app/styles/system/responsive.css, app/styles/mobile-ledger.css
- 661px: 1 rules; app/styles/system/responsive.css
- 920px: 19 rules; app/styles/responsive-920.css, app/styles/route-refinements.css, app/styles/mobile-hardening.css, app/styles/typography-motion.css, app/styles/ca-workspace-layout.css, app/styles/workspace-design.css, app/styles/system/public.css, app/styles/system/responsive.css
- 921px: 3 rules; app/styles/workspace-design.css, app/styles/system/public.css
- 1180px: 11 rules; app/styles/product-core-1.css, app/styles/responsive-1180.css, app/styles/typography-motion.css, app/styles/review-planning.css, app/styles/workspace-design.css, app/styles/system/responsive.css
