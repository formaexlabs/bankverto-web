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

Total !important declarations: 83.

## Existing width conditions

- 360px: 2 rules; app/styles/system/public.css, app/styles/system/responsive.css
- 420px: 2 rules; app/styles/system/responsive.css
- 430px: 2 rules; app/styles/mobile-hardening.css, app/styles/system/responsive.css
- 500px: 1 rules; app/styles/system/responsive.css
- 640px: 2 rules; app/styles/workspace-clarity.css
- 650px: 1 rules; app/styles/workspace-design.css
- 660px: 42 rules; app/globals.css, app/styles/product-core-1.css, app/styles/responsive-660.css, app/styles/route-refinements.css, app/styles/mobile-hardening.css, app/styles/typography-motion.css, app/styles/ca-workspace-layout.css, app/styles/review-planning.css, app/styles/workspace-design.css, app/styles/system/components.css, app/styles/system/workflows.css, app/styles/system/public.css, app/styles/system/responsive.css, app/styles/mobile-ledger.css
- 661px: 1 rules; app/styles/system/responsive.css
- 720px: 1 rules; app/globals.css
- 760px: 10 rules; app/styles/review-planning.css, app/styles/workspace-design.css, app/styles/system/components.css, app/styles/system/workflows.css, app/styles/system/public.css, app/styles/system/responsive.css
- 900px: 1 rules; app/styles/system/responsive.css
- 920px: 9 rules; app/styles/responsive-920.css, app/styles/route-refinements.css, app/styles/mobile-hardening.css, app/styles/typography-motion.css, app/styles/ca-workspace-layout.css, app/styles/system/responsive.css
- 1000px: 1 rules; app/styles/system/public.css
- 1001px: 1 rules; app/styles/system/public.css
- 1023px: 8 rules; app/styles/workspace-design.css, app/styles/system/public.css, app/styles/system/responsive.css
- 1024px: 2 rules; app/styles/workspace-design.css
- 1100px: 3 rules; app/styles/product-core-1.css, app/styles/review-planning.css, app/styles/workspace-design.css
- 1180px: 6 rules; app/styles/responsive-1180.css, app/styles/workspace-design.css, app/styles/system/responsive.css
- 1199px: 1 rules; app/styles/workspace-design.css
- 1280px: 1 rules; app/styles/typography-motion.css
