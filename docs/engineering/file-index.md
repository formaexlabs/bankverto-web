# Bankverto file index

[Repository guide](../../README.md) · [Documentation](../README.md)

This index lists all 1029 tracked files by their role. Regenerate it with `node scripts/repository-index.mjs` after staging file additions, moves, or removals.

## Project and tooling

<details>
<summary>Repository root (16)</summary>

- [`.env.example`](../../.env.example)
- [`.gitattributes`](../../.gitattributes)
- [`.gitignore`](../../.gitignore)
- [`AGENTS.md`](../../AGENTS.md)
- [`CLAUDE.md`](../../CLAUDE.md)
- [`DESIGN.md`](../../DESIGN.md)
- [`PRODUCT.md`](../../PRODUCT.md)
- [`README.md`](../../README.md)
- [`eslint.config.mjs`](../../eslint.config.mjs)
- [`next-env.d.ts`](../../next-env.d.ts)
- [`next.config.ts`](../../next.config.ts)
- [`package-lock.json`](../../package-lock.json)
- [`package.json`](../../package.json)
- [`proxy.ts`](../../proxy.ts)
- [`tsconfig.json`](../../tsconfig.json)
- [`vercel.json`](../../vercel.json)

</details>

<details>
<summary>.github/workflows (6)</summary>

- [`.github/workflows/build.yml`](../../.github/workflows/build.yml)
- [`.github/workflows/ca-billing-layout.yml`](../../.github/workflows/ca-billing-layout.yml)
- [`.github/workflows/ca-preview-contrast.yml`](../../.github/workflows/ca-preview-contrast.yml)
- [`.github/workflows/pricing-system-qa.yml`](../../.github/workflows/pricing-system-qa.yml)
- [`.github/workflows/revamp-v2-browser.yml`](../../.github/workflows/revamp-v2-browser.yml)
- [`.github/workflows/revamp-v2-validation.yml`](../../.github/workflows/revamp-v2-validation.yml)

</details>

<details>
<summary>config (1)</summary>

- [`config/production.mjs`](../../config/production.mjs)

</details>

<details>
<summary>scripts (7)</summary>

- [`scripts/check-migrations.mjs`](../../scripts/check-migrations.mjs)
- [`scripts/check-rendered-policy.mjs`](../../scripts/check-rendered-policy.mjs)
- [`scripts/ci-build.mjs`](../../scripts/ci-build.mjs)
- [`scripts/prepare-local-database.mjs`](../../scripts/prepare-local-database.mjs)
- [`scripts/repository-index.mjs`](../../scripts/repository-index.mjs)
- [`scripts/sync-live-billing.mjs`](../../scripts/sync-live-billing.mjs)
- [`scripts/verify-razorpay-lifecycle.mjs`](../../scripts/verify-razorpay-lifecycle.mjs)

</details>

<details>
<summary>tools/next-eslint-glob (3)</summary>

- [`tools/next-eslint-glob/README.md`](../../tools/next-eslint-glob/README.md)
- [`tools/next-eslint-glob/index.cjs`](../../tools/next-eslint-glob/index.cjs)
- [`tools/next-eslint-glob/package.json`](../../tools/next-eslint-glob/package.json)

</details>

## Server routes

<details>
<summary>app/api/accounts (2)</summary>

- [`app/api/accounts/[id]/route.ts`](../../app/api/accounts/%5Bid%5D/route.ts)
- [`app/api/accounts/route.ts`](../../app/api/accounts/route.ts)

</details>

<details>
<summary>app/api/assistant (1)</summary>

- [`app/api/assistant/route.ts`](../../app/api/assistant/route.ts)

</details>

<details>
<summary>app/api/auth (2)</summary>

- [`app/api/auth/resend/route.ts`](../../app/api/auth/resend/route.ts)
- [`app/api/auth/signup/route.ts`](../../app/api/auth/signup/route.ts)

</details>

<details>
<summary>app/api/billing (9)</summary>

- [`app/api/billing/admin-status/route.ts`](../../app/api/billing/admin-status/route.ts)
- [`app/api/billing/cancel-subscription/route.ts`](../../app/api/billing/cancel-subscription/route.ts)
- [`app/api/billing/change-plan/route.ts`](../../app/api/billing/change-plan/route.ts)
- [`app/api/billing/create-payg-order/route.ts`](../../app/api/billing/create-payg-order/route.ts)
- [`app/api/billing/create-subscription/route.ts`](../../app/api/billing/create-subscription/route.ts)
- [`app/api/billing/currencies/route.ts`](../../app/api/billing/currencies/route.ts)
- [`app/api/billing/sync-plans/route.ts`](../../app/api/billing/sync-plans/route.ts)
- [`app/api/billing/verify-checkout/route.ts`](../../app/api/billing/verify-checkout/route.ts)
- [`app/api/billing/webhook/route.ts`](../../app/api/billing/webhook/route.ts)

</details>

<details>
<summary>app/api/budgets (1)</summary>

- [`app/api/budgets/route.ts`](../../app/api/budgets/route.ts)

</details>

<details>
<summary>app/api/ca (17)</summary>

- [`app/api/ca/audit/route.ts`](../../app/api/ca/audit/route.ts)
- [`app/api/ca/billing/route.ts`](../../app/api/ca/billing/route.ts)
- [`app/api/ca/categories/route.ts`](../../app/api/ca/categories/route.ts)
- [`app/api/ca/clients/route.ts`](../../app/api/ca/clients/route.ts)
- [`app/api/ca/documents/route.ts`](../../app/api/ca/documents/route.ts)
- [`app/api/ca/invites/accept/route.ts`](../../app/api/ca/invites/accept/route.ts)
- [`app/api/ca/invites/route.ts`](../../app/api/ca/invites/route.ts)
- [`app/api/ca/invoices/candidates/route.ts`](../../app/api/ca/invoices/candidates/route.ts)
- [`app/api/ca/invoices/match/route.ts`](../../app/api/ca/invoices/match/route.ts)
- [`app/api/ca/invoices/route.ts`](../../app/api/ca/invoices/route.ts)
- [`app/api/ca/ledger/route.ts`](../../app/api/ca/ledger/route.ts)
- [`app/api/ca/reconciliation/route.ts`](../../app/api/ca/reconciliation/route.ts)
- [`app/api/ca/requests/route.ts`](../../app/api/ca/requests/route.ts)
- [`app/api/ca/review/route.ts`](../../app/api/ca/review/route.ts)
- [`app/api/ca/rules/route.ts`](../../app/api/ca/rules/route.ts)
- [`app/api/ca/workspaces/[id]/route.ts`](../../app/api/ca/workspaces/%5Bid%5D/route.ts)
- [`app/api/ca/workspaces/route.ts`](../../app/api/ca/workspaces/route.ts)

</details>

<details>
<summary>app/api/categories (1)</summary>

- [`app/api/categories/route.ts`](../../app/api/categories/route.ts)

</details>

<details>
<summary>app/api/completeness (1)</summary>

- [`app/api/completeness/route.ts`](../../app/api/completeness/route.ts)

</details>

<details>
<summary>app/api/cron (2)</summary>

- [`app/api/cron/exports/route.ts`](../../app/api/cron/exports/route.ts)
- [`app/api/cron/source-cleanup/route.ts`](../../app/api/cron/source-cleanup/route.ts)

</details>

<details>
<summary>app/api/documents (4)</summary>

- [`app/api/documents/[id]/markdown/route.ts`](../../app/api/documents/%5Bid%5D/markdown/route.ts)
- [`app/api/documents/[id]/route.ts`](../../app/api/documents/%5Bid%5D/route.ts)
- [`app/api/documents/[id]/source-crop/route.ts`](../../app/api/documents/%5Bid%5D/source-crop/route.ts)
- [`app/api/documents/[id]/source/route.ts`](../../app/api/documents/%5Bid%5D/source/route.ts)

</details>

<details>
<summary>app/api/export (8)</summary>

- [`app/api/export/ca/route.ts`](../../app/api/export/ca/route.ts)
- [`app/api/export/csv/route.ts`](../../app/api/export/csv/route.ts)
- [`app/api/export/jobs/[id]/download/route.ts`](../../app/api/export/jobs/%5Bid%5D/download/route.ts)
- [`app/api/export/jobs/route.ts`](../../app/api/export/jobs/route.ts)
- [`app/api/export/json/route.ts`](../../app/api/export/json/route.ts)
- [`app/api/export/schedules/route.ts`](../../app/api/export/schedules/route.ts)
- [`app/api/export/tally/route.ts`](../../app/api/export/tally/route.ts)
- [`app/api/export/xlsx/route.ts`](../../app/api/export/xlsx/route.ts)

</details>

<details>
<summary>app/api/format-support (1)</summary>

- [`app/api/format-support/route.ts`](../../app/api/format-support/route.ts)

</details>

<details>
<summary>app/api/legal (1)</summary>

- [`app/api/legal/accept/route.ts`](../../app/api/legal/accept/route.ts)

</details>

<details>
<summary>app/api/merchant-memory (1)</summary>

- [`app/api/merchant-memory/route.ts`](../../app/api/merchant-memory/route.ts)

</details>

<details>
<summary>app/api/partial-dates (1)</summary>

- [`app/api/partial-dates/route.ts`](../../app/api/partial-dates/route.ts)

</details>

<details>
<summary>app/api/planning (1)</summary>

- [`app/api/planning/route.ts`](../../app/api/planning/route.ts)

</details>

<details>
<summary>app/api/process (1)</summary>

- [`app/api/process/route.ts`](../../app/api/process/route.ts)

</details>

<details>
<summary>app/api/processing-readiness (1)</summary>

- [`app/api/processing-readiness/route.ts`](../../app/api/processing-readiness/route.ts)

</details>

<details>
<summary>app/api/queues (4)</summary>

- [`app/api/queues/export-schedules/route.ts`](../../app/api/queues/export-schedules/route.ts)
- [`app/api/queues/export/route.ts`](../../app/api/queues/export/route.ts)
- [`app/api/queues/process-priority/route.ts`](../../app/api/queues/process-priority/route.ts)
- [`app/api/queues/process/route.ts`](../../app/api/queues/process/route.ts)

</details>

<details>
<summary>app/api/review (1)</summary>

- [`app/api/review/route.ts`](../../app/api/review/route.ts)

</details>

<details>
<summary>app/api/statement-review-row (1)</summary>

- [`app/api/statement-review-row/route.ts`](../../app/api/statement-review-row/route.ts)

</details>

<details>
<summary>app/api/support (2)</summary>

- [`app/api/support/messages/route.ts`](../../app/api/support/messages/route.ts)
- [`app/api/support/route.ts`](../../app/api/support/route.ts)

</details>

<details>
<summary>app/api/transactions (2)</summary>

- [`app/api/transactions/[id]/accounting/route.ts`](../../app/api/transactions/%5Bid%5D/accounting/route.ts)
- [`app/api/transactions/[id]/route.ts`](../../app/api/transactions/%5Bid%5D/route.ts)

</details>

<details>
<summary>app/api/upload (2)</summary>

- [`app/api/upload/allowance/route.ts`](../../app/api/upload/allowance/route.ts)
- [`app/api/upload/route.ts`](../../app/api/upload/route.ts)

</details>

## Presentation and design system

<details>
<summary>app/components (56)</summary>

- [`app/components/AccessPanel.tsx`](../../app/components/AccessPanel.tsx)
- [`app/components/AccountingExport.tsx`](../../app/components/AccountingExport.tsx)
- [`app/components/ActionIcon.tsx`](../../app/components/ActionIcon.tsx)
- [`app/components/AppNav.tsx`](../../app/components/AppNav.tsx)
- [`app/components/AuthForm.tsx`](../../app/components/AuthForm.tsx)
- [`app/components/BenefitReveal.module.css`](../../app/components/BenefitReveal.module.css)
- [`app/components/BenefitReveal.tsx`](../../app/components/BenefitReveal.tsx)
- [`app/components/Brand.tsx`](../../app/components/Brand.tsx)
- [`app/components/BusinessDisclosure.tsx`](../../app/components/BusinessDisclosure.tsx)
- [`app/components/ConfirmAction.tsx`](../../app/components/ConfirmAction.tsx)
- [`app/components/DeleteStatementButton.tsx`](../../app/components/DeleteStatementButton.tsx)
- [`app/components/ExportControls.tsx`](../../app/components/ExportControls.tsx)
- [`app/components/ExportDialog.module.css`](../../app/components/ExportDialog.module.css)
- [`app/components/ExportDialog.tsx`](../../app/components/ExportDialog.tsx)
- [`app/components/FeatureAccess.tsx`](../../app/components/FeatureAccess.tsx)
- [`app/components/FeatureJourneys.module.css`](../../app/components/FeatureJourneys.module.css)
- [`app/components/FeatureJourneys.tsx`](../../app/components/FeatureJourneys.tsx)
- [`app/components/FeatureLanding.module.css`](../../app/components/FeatureLanding.module.css)
- [`app/components/FeatureLanding.tsx`](../../app/components/FeatureLanding.tsx)
- [`app/components/FilterPanel.tsx`](../../app/components/FilterPanel.tsx)
- [`app/components/Footer.tsx`](../../app/components/Footer.tsx)
- [`app/components/FormatSupportUpload.tsx`](../../app/components/FormatSupportUpload.tsx)
- [`app/components/HomeExperience.module.css`](../../app/components/HomeExperience.module.css)
- [`app/components/HomeExperience.tsx`](../../app/components/HomeExperience.tsx)
- [`app/components/HomeV2Hero.module.css`](../../app/components/HomeV2Hero.module.css)
- [`app/components/HomeV2Hero.tsx`](../../app/components/HomeV2Hero.tsx)
- [`app/components/IndiaPeriodLinks.tsx`](../../app/components/IndiaPeriodLinks.tsx)
- [`app/components/LegalLayout.tsx`](../../app/components/LegalLayout.tsx)
- [`app/components/LoadingSignal.tsx`](../../app/components/LoadingSignal.tsx)
- [`app/components/NavigationContext.tsx`](../../app/components/NavigationContext.tsx)
- [`app/components/PageHeader.tsx`](../../app/components/PageHeader.tsx)
- [`app/components/PartialDateCompletion.tsx`](../../app/components/PartialDateCompletion.tsx)
- [`app/components/PersistentShell.tsx`](../../app/components/PersistentShell.tsx)
- [`app/components/PersonalPlanning.tsx`](../../app/components/PersonalPlanning.tsx)
- [`app/components/PolicyAcceptance.tsx`](../../app/components/PolicyAcceptance.tsx)
- [`app/components/ProcessingAvailability.tsx`](../../app/components/ProcessingAvailability.tsx)
- [`app/components/ProcessingStatus.tsx`](../../app/components/ProcessingStatus.tsx)
- [`app/components/PublicWorkspacesMenu.module.css`](../../app/components/PublicWorkspacesMenu.module.css)
- [`app/components/PublicWorkspacesMenu.tsx`](../../app/components/PublicWorkspacesMenu.tsx)
- [`app/components/RefreshPage.tsx`](../../app/components/RefreshPage.tsx)
- [`app/components/RouteProgress.tsx`](../../app/components/RouteProgress.tsx)
- [`app/components/RouteSkeleton.tsx`](../../app/components/RouteSkeleton.tsx)
- [`app/components/RowActions.tsx`](../../app/components/RowActions.tsx)
- [`app/components/ScheduledExportControls.tsx`](../../app/components/ScheduledExportControls.tsx)
- [`app/components/SourceReview.tsx`](../../app/components/SourceReview.tsx)
- [`app/components/StatementCompleteness.tsx`](../../app/components/StatementCompleteness.tsx)
- [`app/components/StatementEvidenceReview.tsx`](../../app/components/StatementEvidenceReview.tsx)
- [`app/components/StatementReviewActions.tsx`](../../app/components/StatementReviewActions.tsx)
- [`app/components/SupportContact.tsx`](../../app/components/SupportContact.tsx)
- [`app/components/TableFrame.tsx`](../../app/components/TableFrame.tsx)
- [`app/components/TransactionAccounting.tsx`](../../app/components/TransactionAccounting.tsx)
- [`app/components/WorkspaceCommand.module.css`](../../app/components/WorkspaceCommand.module.css)
- [`app/components/WorkspaceCommand.tsx`](../../app/components/WorkspaceCommand.tsx)
- [`app/components/WorkspaceContextBar.tsx`](../../app/components/WorkspaceContextBar.tsx)
- [`app/components/WorkspaceNavLink.tsx`](../../app/components/WorkspaceNavLink.tsx)
- [`app/components/WorkspaceUpgrade.tsx`](../../app/components/WorkspaceUpgrade.tsx)

</details>

<details>
<summary>app/components/icons (1)</summary>

- [`app/components/icons/iconRegistry.ts`](../../app/components/icons/iconRegistry.ts)

</details>

<details>
<summary>app/fonts (4)</summary>

- [`app/fonts/pp-neue-corp-normal-medium.otf`](../../app/fonts/pp-neue-corp-normal-medium.otf)
- [`app/fonts/pp-neue-corp-normal-medium.woff2`](../../app/fonts/pp-neue-corp-normal-medium.woff2)
- [`app/fonts/pp-neue-corp-normal-ultrabold.otf`](../../app/fonts/pp-neue-corp-normal-ultrabold.otf)
- [`app/fonts/pp-neue-corp-normal-ultrabold.woff2`](../../app/fonts/pp-neue-corp-normal-ultrabold.woff2)

</details>

<details>
<summary>app/styles (27)</summary>

- [`app/styles/ca-billing-refinement.css`](../../app/styles/ca-billing-refinement.css)
- [`app/styles/ca-workflows.css`](../../app/styles/ca-workflows.css)
- [`app/styles/ca-workspace-layout.css`](../../app/styles/ca-workspace-layout.css)
- [`app/styles/device-refinement.css`](../../app/styles/device-refinement.css)
- [`app/styles/device-viewport.css`](../../app/styles/device-viewport.css)
- [`app/styles/experience-layout.css`](../../app/styles/experience-layout.css)
- [`app/styles/experience-polish.css`](../../app/styles/experience-polish.css)
- [`app/styles/icon-system.css`](../../app/styles/icon-system.css)
- [`app/styles/india.css`](../../app/styles/india.css)
- [`app/styles/marketing-auth.css`](../../app/styles/marketing-auth.css)
- [`app/styles/mobile-hardening.css`](../../app/styles/mobile-hardening.css)
- [`app/styles/mobile-ledger.css`](../../app/styles/mobile-ledger.css)
- [`app/styles/pricing-system.css`](../../app/styles/pricing-system.css)
- [`app/styles/product-core-1.css`](../../app/styles/product-core-1.css)
- [`app/styles/product-core-2.css`](../../app/styles/product-core-2.css)
- [`app/styles/product-core-3.css`](../../app/styles/product-core-3.css)
- [`app/styles/responsive-1180.css`](../../app/styles/responsive-1180.css)
- [`app/styles/responsive-660.css`](../../app/styles/responsive-660.css)
- [`app/styles/responsive-920.css`](../../app/styles/responsive-920.css)
- [`app/styles/responsive-global.css`](../../app/styles/responsive-global.css)
- [`app/styles/revamp-v2.css`](../../app/styles/revamp-v2.css)
- [`app/styles/review-planning.css`](../../app/styles/review-planning.css)
- [`app/styles/route-refinements.css`](../../app/styles/route-refinements.css)
- [`app/styles/statement-footer.css`](../../app/styles/statement-footer.css)
- [`app/styles/typography-motion.css`](../../app/styles/typography-motion.css)
- [`app/styles/workspace-clarity.css`](../../app/styles/workspace-clarity.css)
- [`app/styles/workspace-design.css`](../../app/styles/workspace-design.css)

</details>

<details>
<summary>app/styles/system (5)</summary>

- [`app/styles/system/components.css`](../../app/styles/system/components.css)
- [`app/styles/system/public.css`](../../app/styles/system/public.css)
- [`app/styles/system/responsive.css`](../../app/styles/system/responsive.css)
- [`app/styles/system/shell.css`](../../app/styles/system/shell.css)
- [`app/styles/system/workflows.css`](../../app/styles/system/workflows.css)

</details>

## Pages and shared application entry points

<details>
<summary>app/accountant-workspace (1)</summary>

- [`app/accountant-workspace/page.tsx`](../../app/accountant-workspace/page.tsx)

</details>

<details>
<summary>app/accounts (4)</summary>

- [`app/accounts/[id]/page.tsx`](../../app/accounts/%5Bid%5D/page.tsx)
- [`app/accounts/layout.tsx`](../../app/accounts/layout.tsx)
- [`app/accounts/loading.tsx`](../../app/accounts/loading.tsx)
- [`app/accounts/page.tsx`](../../app/accounts/page.tsx)

</details>

<details>
<summary>app/admin (6)</summary>

- [`app/admin/RazorpayActivation.tsx`](../../app/admin/RazorpayActivation.tsx)
- [`app/admin/SupportInbox.tsx`](../../app/admin/SupportInbox.tsx)
- [`app/admin/coverage/page.tsx`](../../app/admin/coverage/page.tsx)
- [`app/admin/diagnostics/page.tsx`](../../app/admin/diagnostics/page.tsx)
- [`app/admin/layout.tsx`](../../app/admin/layout.tsx)
- [`app/admin/page.tsx`](../../app/admin/page.tsx)

</details>

<details>
<summary>app/analytics (4)</summary>

- [`app/analytics/AnalyticsAccountSelect.tsx`](../../app/analytics/AnalyticsAccountSelect.tsx)
- [`app/analytics/layout.tsx`](../../app/analytics/layout.tsx)
- [`app/analytics/loading.tsx`](../../app/analytics/loading.tsx)
- [`app/analytics/page.tsx`](../../app/analytics/page.tsx)

</details>

<details>
<summary>app/assistant (2)</summary>

- [`app/assistant/layout.tsx`](../../app/assistant/layout.tsx)
- [`app/assistant/page.tsx`](../../app/assistant/page.tsx)

</details>

<details>
<summary>app/auth (2)</summary>

- [`app/auth/callback/route.ts`](../../app/auth/callback/route.ts)
- [`app/auth/confirm/route.ts`](../../app/auth/confirm/route.ts)

</details>

<details>
<summary>app/bank-statement-converter (1)</summary>

- [`app/bank-statement-converter/page.tsx`](../../app/bank-statement-converter/page.tsx)

</details>

<details>
<summary>app/billing (5)</summary>

- [`app/billing/ChangePlan.tsx`](../../app/billing/ChangePlan.tsx)
- [`app/billing/SubscriptionActions.tsx`](../../app/billing/SubscriptionActions.tsx)
- [`app/billing/layout.tsx`](../../app/billing/layout.tsx)
- [`app/billing/page.tsx`](../../app/billing/page.tsx)
- [`app/billing/upgrade/page.tsx`](../../app/billing/upgrade/page.tsx)

</details>

<details>
<summary>app/budgets (3)</summary>

- [`app/budgets/layout.tsx`](../../app/budgets/layout.tsx)
- [`app/budgets/loading.tsx`](../../app/budgets/loading.tsx)
- [`app/budgets/page.tsx`](../../app/budgets/page.tsx)

</details>

<details>
<summary>app/ca (43)</summary>

- [`app/ca/CAWorkspaceGate.tsx`](../../app/ca/CAWorkspaceGate.tsx)
- [`app/ca/CAWorkspaceLink.tsx`](../../app/ca/CAWorkspaceLink.tsx)
- [`app/ca/CAWorkspaceSwitcher.tsx`](../../app/ca/CAWorkspaceSwitcher.tsx)
- [`app/ca/audit/layout.tsx`](../../app/ca/audit/layout.tsx)
- [`app/ca/audit/page.tsx`](../../app/ca/audit/page.tsx)
- [`app/ca/billing/layout.tsx`](../../app/ca/billing/layout.tsx)
- [`app/ca/billing/page.tsx`](../../app/ca/billing/page.tsx)
- [`app/ca/billing/upgrade/page.tsx`](../../app/ca/billing/upgrade/page.tsx)
- [`app/ca/clients/layout.tsx`](../../app/ca/clients/layout.tsx)
- [`app/ca/clients/page.tsx`](../../app/ca/clients/page.tsx)
- [`app/ca/documents/[id]/page.tsx`](../../app/ca/documents/%5Bid%5D/page.tsx)
- [`app/ca/documents/layout.tsx`](../../app/ca/documents/layout.tsx)
- [`app/ca/documents/page.tsx`](../../app/ca/documents/page.tsx)
- [`app/ca/invite/accept/layout.tsx`](../../app/ca/invite/accept/layout.tsx)
- [`app/ca/invite/accept/page.tsx`](../../app/ca/invite/accept/page.tsx)
- [`app/ca/invites/layout.tsx`](../../app/ca/invites/layout.tsx)
- [`app/ca/invites/page.tsx`](../../app/ca/invites/page.tsx)
- [`app/ca/invoices/invoices.css`](../../app/ca/invoices/invoices.css)
- [`app/ca/invoices/layout.tsx`](../../app/ca/invoices/layout.tsx)
- [`app/ca/invoices/page.tsx`](../../app/ca/invoices/page.tsx)
- [`app/ca/layout.tsx`](../../app/ca/layout.tsx)
- [`app/ca/ledger/layout.tsx`](../../app/ca/ledger/layout.tsx)
- [`app/ca/ledger/page.tsx`](../../app/ca/ledger/page.tsx)
- [`app/ca/loading.tsx`](../../app/ca/loading.tsx)
- [`app/ca/page.tsx`](../../app/ca/page.tsx)
- [`app/ca/portal/layout.tsx`](../../app/ca/portal/layout.tsx)
- [`app/ca/portal/page.tsx`](../../app/ca/portal/page.tsx)
- [`app/ca/reconciliation/layout.tsx`](../../app/ca/reconciliation/layout.tsx)
- [`app/ca/reconciliation/page.tsx`](../../app/ca/reconciliation/page.tsx)
- [`app/ca/reports/layout.tsx`](../../app/ca/reports/layout.tsx)
- [`app/ca/reports/page.tsx`](../../app/ca/reports/page.tsx)
- [`app/ca/requests/layout.tsx`](../../app/ca/requests/layout.tsx)
- [`app/ca/requests/page.tsx`](../../app/ca/requests/page.tsx)
- [`app/ca/review/layout.tsx`](../../app/ca/review/layout.tsx)
- [`app/ca/review/page.tsx`](../../app/ca/review/page.tsx)
- [`app/ca/rules/layout.tsx`](../../app/ca/rules/layout.tsx)
- [`app/ca/rules/page.tsx`](../../app/ca/rules/page.tsx)
- [`app/ca/settings/CASettingsClient.tsx`](../../app/ca/settings/CASettingsClient.tsx)
- [`app/ca/settings/layout.tsx`](../../app/ca/settings/layout.tsx)
- [`app/ca/settings/page.tsx`](../../app/ca/settings/page.tsx)
- [`app/ca/support/page.tsx`](../../app/ca/support/page.tsx)
- [`app/ca/upload/layout.tsx`](../../app/ca/upload/layout.tsx)
- [`app/ca/upload/page.tsx`](../../app/ca/upload/page.tsx)

</details>

<details>
<summary>app/contact (1)</summary>

- [`app/contact/page.tsx`](../../app/contact/page.tsx)

</details>

<details>
<summary>app/cookies (2)</summary>

- [`app/cookies/layout.tsx`](../../app/cookies/layout.tsx)
- [`app/cookies/page.tsx`](../../app/cookies/page.tsx)

</details>

<details>
<summary>app/dashboard (4)</summary>

- [`app/dashboard/DashboardLive.tsx`](../../app/dashboard/DashboardLive.tsx)
- [`app/dashboard/layout.tsx`](../../app/dashboard/layout.tsx)
- [`app/dashboard/loading.tsx`](../../app/dashboard/loading.tsx)
- [`app/dashboard/page.tsx`](../../app/dashboard/page.tsx)

</details>

<details>
<summary>app (10)</summary>

- [`app/error.tsx`](../../app/error.tsx)
- [`app/globals.css`](../../app/globals.css)
- [`app/layout.tsx`](../../app/layout.tsx)
- [`app/loading.tsx`](../../app/loading.tsx)
- [`app/manifest.ts`](../../app/manifest.ts)
- [`app/not-found.tsx`](../../app/not-found.tsx)
- [`app/opengraph-image.tsx`](../../app/opengraph-image.tsx)
- [`app/page.tsx`](../../app/page.tsx)
- [`app/robots.ts`](../../app/robots.ts)
- [`app/sitemap.ts`](../../app/sitemap.ts)

</details>

<details>
<summary>app/eula (1)</summary>

- [`app/eula/page.tsx`](../../app/eula/page.tsx)

</details>

<details>
<summary>app/features (2)</summary>

- [`app/features/FeaturesPage.module.css`](../../app/features/FeaturesPage.module.css)
- [`app/features/page.tsx`](../../app/features/page.tsx)

</details>

<details>
<summary>app/forgot-password (2)</summary>

- [`app/forgot-password/layout.tsx`](../../app/forgot-password/layout.tsx)
- [`app/forgot-password/page.tsx`](../../app/forgot-password/page.tsx)

</details>

<details>
<summary>app/login (2)</summary>

- [`app/login/layout.tsx`](../../app/login/layout.tsx)
- [`app/login/page.tsx`](../../app/login/page.tsx)

</details>

<details>
<summary>app/merchant-memory (3)</summary>

- [`app/merchant-memory/MerchantMemoryTable.tsx`](../../app/merchant-memory/MerchantMemoryTable.tsx)
- [`app/merchant-memory/layout.tsx`](../../app/merchant-memory/layout.tsx)
- [`app/merchant-memory/page.tsx`](../../app/merchant-memory/page.tsx)

</details>

<details>
<summary>app/personal-finance (1)</summary>

- [`app/personal-finance/page.tsx`](../../app/personal-finance/page.tsx)

</details>

<details>
<summary>app/policies (2)</summary>

- [`app/policies/layout.tsx`](../../app/policies/layout.tsx)
- [`app/policies/page.tsx`](../../app/policies/page.tsx)

</details>

<details>
<summary>app/pricing (4)</summary>

- [`app/pricing/PricingCheckout.tsx`](../../app/pricing/PricingCheckout.tsx)
- [`app/pricing/PricingExperience.module.css`](../../app/pricing/PricingExperience.module.css)
- [`app/pricing/layout.tsx`](../../app/pricing/layout.tsx)
- [`app/pricing/page.tsx`](../../app/pricing/page.tsx)

</details>

<details>
<summary>app/privacy (2)</summary>

- [`app/privacy/layout.tsx`](../../app/privacy/layout.tsx)
- [`app/privacy/page.tsx`](../../app/privacy/page.tsx)

</details>

<details>
<summary>app/refunds (1)</summary>

- [`app/refunds/page.tsx`](../../app/refunds/page.tsx)

</details>

<details>
<summary>app/reports (3)</summary>

- [`app/reports/layout.tsx`](../../app/reports/layout.tsx)
- [`app/reports/loading.tsx`](../../app/reports/loading.tsx)
- [`app/reports/page.tsx`](../../app/reports/page.tsx)

</details>

<details>
<summary>app/reset-password (2)</summary>

- [`app/reset-password/layout.tsx`](../../app/reset-password/layout.tsx)
- [`app/reset-password/page.tsx`](../../app/reset-password/page.tsx)

</details>

<details>
<summary>app/settings (4)</summary>

- [`app/settings/SettingsClient.tsx`](../../app/settings/SettingsClient.tsx)
- [`app/settings/layout.tsx`](../../app/settings/layout.tsx)
- [`app/settings/loading.tsx`](../../app/settings/loading.tsx)
- [`app/settings/page.tsx`](../../app/settings/page.tsx)

</details>

<details>
<summary>app/signup (2)</summary>

- [`app/signup/layout.tsx`](../../app/signup/layout.tsx)
- [`app/signup/page.tsx`](../../app/signup/page.tsx)

</details>

<details>
<summary>app/statements (9)</summary>

- [`app/statements/[id]/AccountAssignment.tsx`](../../app/statements/%5Bid%5D/AccountAssignment.tsx)
- [`app/statements/[id]/StatementDetail.tsx`](../../app/statements/%5Bid%5D/StatementDetail.tsx)
- [`app/statements/[id]/StatementProcessing.tsx`](../../app/statements/%5Bid%5D/StatementProcessing.tsx)
- [`app/statements/[id]/layout.tsx`](../../app/statements/%5Bid%5D/layout.tsx)
- [`app/statements/[id]/loading.tsx`](../../app/statements/%5Bid%5D/loading.tsx)
- [`app/statements/[id]/page.tsx`](../../app/statements/%5Bid%5D/page.tsx)
- [`app/statements/layout.tsx`](../../app/statements/layout.tsx)
- [`app/statements/loading.tsx`](../../app/statements/loading.tsx)
- [`app/statements/page.tsx`](../../app/statements/page.tsx)

</details>

<details>
<summary>app/subprocessors (1)</summary>

- [`app/subprocessors/page.tsx`](../../app/subprocessors/page.tsx)

</details>

<details>
<summary>app/subscriptions (2)</summary>

- [`app/subscriptions/layout.tsx`](../../app/subscriptions/layout.tsx)
- [`app/subscriptions/page.tsx`](../../app/subscriptions/page.tsx)

</details>

<details>
<summary>app/support (3)</summary>

- [`app/support/SupportClient.tsx`](../../app/support/SupportClient.tsx)
- [`app/support/layout.tsx`](../../app/support/layout.tsx)
- [`app/support/page.tsx`](../../app/support/page.tsx)

</details>

<details>
<summary>app/terms (2)</summary>

- [`app/terms/layout.tsx`](../../app/terms/layout.tsx)
- [`app/terms/page.tsx`](../../app/terms/page.tsx)

</details>

<details>
<summary>app/transactions (4)</summary>

- [`app/transactions/TransactionTable.tsx`](../../app/transactions/TransactionTable.tsx)
- [`app/transactions/layout.tsx`](../../app/transactions/layout.tsx)
- [`app/transactions/loading.tsx`](../../app/transactions/loading.tsx)
- [`app/transactions/page.tsx`](../../app/transactions/page.tsx)

</details>

<details>
<summary>app/upload (3)</summary>

- [`app/upload/UploadClient.tsx`](../../app/upload/UploadClient.tsx)
- [`app/upload/layout.tsx`](../../app/upload/layout.tsx)
- [`app/upload/page.tsx`](../../app/upload/page.tsx)

</details>

<details>
<summary>app/workspaces (7)</summary>

- [`app/workspaces/CreateWorkspace.tsx`](../../app/workspaces/CreateWorkspace.tsx)
- [`app/workspaces/WorkspaceChoice.tsx`](../../app/workspaces/WorkspaceChoice.tsx)
- [`app/workspaces/layout.tsx`](../../app/workspaces/layout.tsx)
- [`app/workspaces/loading.tsx`](../../app/workspaces/loading.tsx)
- [`app/workspaces/new/layout.tsx`](../../app/workspaces/new/layout.tsx)
- [`app/workspaces/new/page.tsx`](../../app/workspaces/new/page.tsx)
- [`app/workspaces/page.tsx`](../../app/workspaces/page.tsx)

</details>

## Domain and service modules

<details>
<summary>Ledger, CA, and planning (19)</summary>

- [`lib/accounting.ts`](../../lib/accounting.ts)
- [`lib/balance-deltas.ts`](../../lib/balance-deltas.ts)
- [`lib/ca-invoice-aging.ts`](../../lib/ca-invoice-aging.ts)
- [`lib/ca-invoice-context.ts`](../../lib/ca-invoice-context.ts)
- [`lib/ca-invoice-validation.ts`](../../lib/ca-invoice-validation.ts)
- [`lib/ca-navigation.ts`](../../lib/ca-navigation.ts)
- [`lib/ca-page-access.ts`](../../lib/ca-page-access.ts)
- [`lib/ca-workspace-request.ts`](../../lib/ca-workspace-request.ts)
- [`lib/currencies.ts`](../../lib/currencies.ts)
- [`lib/currency-data.json`](../../lib/currency-data.json)
- [`lib/debt-planning.ts`](../../lib/debt-planning.ts)
- [`lib/decimal-format.ts`](../../lib/decimal-format.ts)
- [`lib/display-date.ts`](../../lib/display-date.ts)
- [`lib/india.ts`](../../lib/india.ts)
- [`lib/personal-workspace-context.ts`](../../lib/personal-workspace-context.ts)
- [`lib/rule-preview.ts`](../../lib/rule-preview.ts)
- [`lib/transaction-filters.ts`](../../lib/transaction-filters.ts)
- [`lib/transaction-identity.ts`](../../lib/transaction-identity.ts)
- [`lib/transaction-meaning.ts`](../../lib/transaction-meaning.ts)

</details>

<details>
<summary>Email, support, assistant, and public content (7)</summary>

- [`lib/assistant-reply.ts`](../../lib/assistant-reply.ts)
- [`lib/browser-clock.ts`](../../lib/browser-clock.ts)
- [`lib/contact.ts`](../../lib/contact.ts)
- [`lib/public-product-pages.ts`](../../lib/public-product-pages.ts)
- [`lib/seo.ts`](../../lib/seo.ts)
- [`lib/support-deadlines.ts`](../../lib/support-deadlines.ts)
- [`lib/transactional-mail.ts`](../../lib/transactional-mail.ts)

</details>

<details>
<summary>Access, requests, and policy (12)</summary>

- [`lib/audit.ts`](../../lib/audit.ts)
- [`lib/legal-business.ts`](../../lib/legal-business.ts)
- [`lib/legal-policy.ts`](../../lib/legal-policy.ts)
- [`lib/machine-routes.ts`](../../lib/machine-routes.ts)
- [`lib/navigation.ts`](../../lib/navigation.ts)
- [`lib/request-body.ts`](../../lib/request-body.ts)
- [`lib/request-validation.ts`](../../lib/request-validation.ts)
- [`lib/retired-feature-page.ts`](../../lib/retired-feature-page.ts)
- [`lib/retired-feature-response.ts`](../../lib/retired-feature-response.ts)
- [`lib/security-policy.ts`](../../lib/security-policy.ts)
- [`lib/workflow-context.ts`](../../lib/workflow-context.ts)
- [`lib/workspace-routes.ts`](../../lib/workspace-routes.ts)

</details>

<details>
<summary>Billing, payments, and product pricing (6)</summary>

- [`lib/billing-bridge.ts`](../../lib/billing-bridge.ts)
- [`lib/billing-readiness.ts`](../../lib/billing-readiness.ts)
- [`lib/public-plan-copy.ts`](../../lib/public-plan-copy.ts)
- [`lib/razorpay-checkout.ts`](../../lib/razorpay-checkout.ts)
- [`lib/razorpay.ts`](../../lib/razorpay.ts)
- [`lib/upgrade-routing.ts`](../../lib/upgrade-routing.ts)

</details>

<details>
<summary>lib/billing (1)</summary>

- [`lib/billing/webhook-reconciliation.ts`](../../lib/billing/webhook-reconciliation.ts)

</details>

<details>
<summary>Statement ingestion and processing (25)</summary>

- [`lib/delete-statement.ts`](../../lib/delete-statement.ts)
- [`lib/enrichment-progress.ts`](../../lib/enrichment-progress.ts)
- [`lib/extraction-evidence.ts`](../../lib/extraction-evidence.ts)
- [`lib/format-coverage-bridge.ts`](../../lib/format-coverage-bridge.ts)
- [`lib/format-support.ts`](../../lib/format-support.ts)
- [`lib/processing-cloudflare-job.ts`](../../lib/processing-cloudflare-job.ts)
- [`lib/processing-cloudflare-password.ts`](../../lib/processing-cloudflare-password.ts)
- [`lib/processing-errors.ts`](../../lib/processing-errors.ts)
- [`lib/processing-priority.ts`](../../lib/processing-priority.ts)
- [`lib/processing-readiness.ts`](../../lib/processing-readiness.ts)
- [`lib/processing-source-pdf.ts`](../../lib/processing-source-pdf.ts)
- [`lib/processing-workers-ai.d.mts`](../../lib/processing-workers-ai.d.mts)
- [`lib/processing-workers-ai.mjs`](../../lib/processing-workers-ai.mjs)
- [`lib/resumable-http.ts`](../../lib/resumable-http.ts)
- [`lib/statement-auto-recovery.ts`](../../lib/statement-auto-recovery.ts)
- [`lib/statement-completeness.ts`](../../lib/statement-completeness.ts)
- [`lib/statement-currencies.ts`](../../lib/statement-currencies.ts)
- [`lib/statement-evidence.ts`](../../lib/statement-evidence.ts)
- [`lib/statement-languages.ts`](../../lib/statement-languages.ts)
- [`lib/upload-allowance.ts`](../../lib/upload-allowance.ts)
- [`lib/upload-preparation.ts`](../../lib/upload-preparation.ts)
- [`lib/upload-request.ts`](../../lib/upload-request.ts)
- [`lib/upload-resume.ts`](../../lib/upload-resume.ts)
- [`lib/upload-source.ts`](../../lib/upload-source.ts)
- [`lib/visible-polling.ts`](../../lib/visible-polling.ts)

</details>

<details>
<summary>lib/email (1)</summary>

- [`lib/email/transactional-outbox.ts`](../../lib/email/transactional-outbox.ts)

</details>

<details>
<summary>Exports (5)</summary>

- [`lib/excel.ts`](../../lib/excel.ts)
- [`lib/export-layout.ts`](../../lib/export-layout.ts)
- [`lib/export-polling.ts`](../../lib/export-polling.ts)
- [`lib/export-worker-bridge.ts`](../../lib/export-worker-bridge.ts)
- [`lib/exports.ts`](../../lib/exports.ts)

</details>

<details>
<summary>lib/supabase (6)</summary>

- [`lib/supabase/browser.ts`](../../lib/supabase/browser.ts)
- [`lib/supabase/cookie-options.ts`](../../lib/supabase/cookie-options.ts)
- [`lib/supabase/public-catalog.ts`](../../lib/supabase/public-catalog.ts)
- [`lib/supabase/server.ts`](../../lib/supabase/server.ts)
- [`lib/supabase/service-admin.ts`](../../lib/supabase/service-admin.ts)
- [`lib/supabase/service-fetch.ts`](../../lib/supabase/service-fetch.ts)

</details>

## Production database and migration history

<details>
<summary>database (5)</summary>

- [`database/README.md`](../../database/README.md)
- [`database/final-audit-2026-10-22.md`](../../database/final-audit-2026-10-22.md)
- [`database/graded-review-release.md`](../../database/graded-review-release.md)
- [`database/replay-acceptance-2026-10-22.md`](../../database/replay-acceptance-2026-10-22.md)
- [`database/transactional-mail-acceptance-2026-10-24.md`](../../database/transactional-mail-acceptance-2026-10-24.md)

</details>

<details>
<summary>database/local-bootstrap (3)</summary>

- [`database/local-bootstrap/20261002104500_normalize_transaction_identity_quality.sql`](../../database/local-bootstrap/20261002104500_normalize_transaction_identity_quality.sql)
- [`database/local-bootstrap/20990101000000_local_catalog_reconciliation.sql`](../../database/local-bootstrap/20990101000000_local_catalog_reconciliation.sql)
- [`database/local-bootstrap/manifest.json`](../../database/local-bootstrap/manifest.json)

</details>

<details>
<summary>database/replay-evidence (4)</summary>

- [`database/replay-evidence/acceptance-2026-10-22.json`](../../database/replay-evidence/acceptance-2026-10-22.json)
- [`database/replay-evidence/catalog-metadata.sql`](../../database/replay-evidence/catalog-metadata.sql)
- [`database/replay-evidence/final-audit-2026-10-22.json`](../../database/replay-evidence/final-audit-2026-10-22.json)
- [`database/replay-evidence/hosted-rls-prerequisite.sql`](../../database/replay-evidence/hosted-rls-prerequisite.sql)

</details>

<details>
<summary>database/supabase (1)</summary>

- [`database/supabase/config.toml`](../../database/supabase/config.toml)

</details>

<details>
<summary>database/supabase/functions (3)</summary>

- [`database/supabase/functions/enqueue-processing/README.md`](../../database/supabase/functions/enqueue-processing/README.md)
- [`database/supabase/functions/enqueue-processing/deno.json`](../../database/supabase/functions/enqueue-processing/deno.json)
- [`database/supabase/functions/enqueue-processing/index.ts`](../../database/supabase/functions/enqueue-processing/index.ts)

</details>

<details>
<summary>database/supabase/migrations (207)</summary>

- [`database/supabase/migrations/20260923163602_initial_bankverto_schema.sql`](../../database/supabase/migrations/20260923163602_initial_bankverto_schema.sql)
- [`database/supabase/migrations/20260923163816_upload_quota_and_categories.sql`](../../database/supabase/migrations/20260923163816_upload_quota_and_categories.sql)
- [`database/supabase/migrations/20260923165910_processing_integrity_and_auto_trigger.sql`](../../database/supabase/migrations/20260923165910_processing_integrity_and_auto_trigger.sql)
- [`database/supabase/migrations/20260923170649_production_integrity_indexes_and_timestamps.sql`](../../database/supabase/migrations/20260923170649_production_integrity_indexes_and_timestamps.sql)
- [`database/supabase/migrations/20260923174320_fix_global_category_rls.sql`](../../database/supabase/migrations/20260923174320_fix_global_category_rls.sql)
- [`database/supabase/migrations/20260923175339_atomic_document_transaction_replace.sql`](../../database/supabase/migrations/20260923175339_atomic_document_transaction_replace.sql)
- [`database/supabase/migrations/20260923182338_razorpay_billing_entitlements.sql`](../../database/supabase/migrations/20260923182338_razorpay_billing_entitlements.sql)
- [`database/supabase/migrations/20260923182542_billing_webhook_idempotency.sql`](../../database/supabase/migrations/20260923182542_billing_webhook_idempotency.sql)
- [`database/supabase/migrations/20260923182633_activate_entitlements_only_after_payment.sql`](../../database/supabase/migrations/20260923182633_activate_entitlements_only_after_payment.sql)
- [`database/supabase/migrations/20260923182804_ca_workspace_and_feature_entitlements.sql`](../../database/supabase/migrations/20260923182804_ca_workspace_and_feature_entitlements.sql)
- [`database/supabase/migrations/20260923182811_personal_usage_entitlement_helpers.sql`](../../database/supabase/migrations/20260923182811_personal_usage_entitlement_helpers.sql)
- [`database/supabase/migrations/20260923183153_enforce_usage_quotas_and_exact_plan_features.sql`](../../database/supabase/migrations/20260923183153_enforce_usage_quotas_and_exact_plan_features.sql)
- [`database/supabase/migrations/20260923183304_tighten_billing_rpc_execute_privileges.sql`](../../database/supabase/migrations/20260923183304_tighten_billing_rpc_execute_privileges.sql)
- [`database/supabase/migrations/20260923183311_harden_trigger_function_search_paths.sql`](../../database/supabase/migrations/20260923183311_harden_trigger_function_search_paths.sql)
- [`database/supabase/migrations/20260923183320_remove_remaining_public_billing_rpcs.sql`](../../database/supabase/migrations/20260923183320_remove_remaining_public_billing_rpcs.sql)
- [`database/supabase/migrations/20260923183328_consume_ca_payg_overage_atomically.sql`](../../database/supabase/migrations/20260923183328_consume_ca_payg_overage_atomically.sql)
- [`database/supabase/migrations/20260923183337_lock_ca_payg_quota_consumption.sql`](../../database/supabase/migrations/20260923183337_lock_ca_payg_quota_consumption.sql)
- [`database/supabase/migrations/20260923183352_complete_ca_plan_feature_matrix.sql`](../../database/supabase/migrations/20260923183352_complete_ca_plan_feature_matrix.sql)
- [`database/supabase/migrations/20260923183712_enforce_ca_workspace_limits.sql`](../../database/supabase/migrations/20260923183712_enforce_ca_workspace_limits.sql)
- [`database/supabase/migrations/20260923184040_ca_workspace_integrity_and_invites.sql`](../../database/supabase/migrations/20260923184040_ca_workspace_integrity_and_invites.sql)
- [`database/supabase/migrations/20260923184219_ca_team_read_rpc.sql`](../../database/supabase/migrations/20260923184219_ca_team_read_rpc.sql)
- [`database/supabase/migrations/20260923184950_ca_billing_usage_and_document_helpers.sql`](../../database/supabase/migrations/20260923184950_ca_billing_usage_and_document_helpers.sql)
- [`database/supabase/migrations/20260923185618_tighten_security_definer_function_grants.sql`](../../database/supabase/migrations/20260923185618_tighten_security_definer_function_grants.sql)
- [`database/supabase/migrations/20260923190126_ca_client_scoped_rls_and_indexes.sql`](../../database/supabase/migrations/20260923190126_ca_client_scoped_rls_and_indexes.sql)
- [`database/supabase/migrations/20260923190155_harden_ca_manager_rpc_authorization.sql`](../../database/supabase/migrations/20260923190155_harden_ca_manager_rpc_authorization.sql)
- [`database/supabase/migrations/20260923190210_harden_ca_membership_and_invite_acceptance.sql`](../../database/supabase/migrations/20260923190210_harden_ca_membership_and_invite_acceptance.sql)
- [`database/supabase/migrations/20260923190229_fix_invitation_acceptance_quota_check.sql`](../../database/supabase/migrations/20260923190229_fix_invitation_acceptance_quota_check.sql)
- [`database/supabase/migrations/20260923190306_restrict_rls_only_function_execution.sql`](../../database/supabase/migrations/20260923190306_restrict_rls_only_function_execution.sql)
- [`database/supabase/migrations/20260923190312_restore_rls_helper_execution_grants.sql`](../../database/supabase/migrations/20260923190312_restore_rls_helper_execution_grants.sql)
- [`database/supabase/migrations/20260923190323_optimize_rls_indexes_and_policies.sql`](../../database/supabase/migrations/20260923190323_optimize_rls_indexes_and_policies.sql)
- [`database/supabase/migrations/20260923190637_enforce_billing_family_integrity.sql`](../../database/supabase/migrations/20260923190637_enforce_billing_family_integrity.sql)
- [`database/supabase/migrations/20260923190835_make_processing_quota_transactional.sql`](../../database/supabase/migrations/20260923190835_make_processing_quota_transactional.sql)
- [`database/supabase/migrations/20260923191953_harden_personal_entitlement_rpc_identity.sql`](../../database/supabase/migrations/20260923191953_harden_personal_entitlement_rpc_identity.sql)
- [`database/supabase/migrations/20260924042022_ai_transaction_intelligence_fields.sql`](../../database/supabase/migrations/20260924042022_ai_transaction_intelligence_fields.sql)
- [`database/supabase/migrations/20260924042035_extend_processing_finalizer_for_ai_fields.sql`](../../database/supabase/migrations/20260924042035_extend_processing_finalizer_for_ai_fields.sql)
- [`database/supabase/migrations/20260924064238_20260924000100_phase7_rls_hardening.sql`](../../database/supabase/migrations/20260924064238_20260924000100_phase7_rls_hardening.sql)
- [`database/supabase/migrations/20260924064349_20260924000101_phase7_storage_rls.sql`](../../database/supabase/migrations/20260924064349_20260924000101_phase7_storage_rls.sql)
- [`database/supabase/migrations/20260924064436_20260924000102_phase7_webhook_retry_state.sql`](../../database/supabase/migrations/20260924064436_20260924000102_phase7_webhook_retry_state.sql)
- [`database/supabase/migrations/20260924180943_phase7_final_auth_hardening.sql`](../../database/supabase/migrations/20260924180943_phase7_final_auth_hardening.sql)
- [`database/supabase/migrations/20260924181019_phase7_upload_quota.sql`](../../database/supabase/migrations/20260924181019_phase7_upload_quota.sql)
- [`database/supabase/migrations/20260924183333_20260924000200_phase7_upload_quota.sql`](../../database/supabase/migrations/20260924183333_20260924000200_phase7_upload_quota.sql)
- [`database/supabase/migrations/20260924183336_20260924000201_phase7_upload_quota_race_hardening.sql`](../../database/supabase/migrations/20260924183336_20260924000201_phase7_upload_quota_race_hardening.sql)
- [`database/supabase/migrations/20260924183340_20260924000300_phase7_final_auth_hardening.sql`](../../database/supabase/migrations/20260924183340_20260924000300_phase7_final_auth_hardening.sql)
- [`database/supabase/migrations/20260924183345_20260924000301_phase7_payg_idempotency.sql`](../../database/supabase/migrations/20260924183345_20260924000301_phase7_payg_idempotency.sql)
- [`database/supabase/migrations/20260924183349_20260924000302_phase7_payg_insert_rls.sql`](../../database/supabase/migrations/20260924183349_20260924000302_phase7_payg_insert_rls.sql)
- [`database/supabase/migrations/20260924183403_phase8_fk_index_sync_1.sql`](../../database/supabase/migrations/20260924183403_phase8_fk_index_sync_1.sql)
- [`database/supabase/migrations/20260924183408_phase8_fk_index_sync_3.sql`](../../database/supabase/migrations/20260924183408_phase8_fk_index_sync_3.sql)
- [`database/supabase/migrations/20260924183410_phase8_fk_index_sync_4.sql`](../../database/supabase/migrations/20260924183410_phase8_fk_index_sync_4.sql)
- [`database/supabase/migrations/20260924183413_phase8_fk_index_sync_5.sql`](../../database/supabase/migrations/20260924183413_phase8_fk_index_sync_5.sql)
- [`database/supabase/migrations/20260924183418_phase8_fk_index_sync_6.sql`](../../database/supabase/migrations/20260924183418_phase8_fk_index_sync_6.sql)
- [`database/supabase/migrations/20260924183422_phase8_fk_index_sync_7.sql`](../../database/supabase/migrations/20260924183422_phase8_fk_index_sync_7.sql)
- [`database/supabase/migrations/20260924183425_phase8_fk_index_sync_8.sql`](../../database/supabase/migrations/20260924183425_phase8_fk_index_sync_8.sql)
- [`database/supabase/migrations/20260924190349_phase8_async_processing_worker_hardening_v2.sql`](../../database/supabase/migrations/20260924190349_phase8_async_processing_worker_hardening_v2.sql)
- [`database/supabase/migrations/20260924193353_phase8_harden_processing_job_claims.sql`](../../database/supabase/migrations/20260924193353_phase8_harden_processing_job_claims.sql)
- [`database/supabase/migrations/20260925043421_phase8_retry_and_password_expiry_hardening.sql`](../../database/supabase/migrations/20260925043421_phase8_retry_and_password_expiry_hardening.sql)
- [`database/supabase/migrations/20260925043452_phase8_processing_chunks_document_fk_index.sql`](../../database/supabase/migrations/20260925043452_phase8_processing_chunks_document_fk_index.sql)
- [`database/supabase/migrations/20260925044017_phase8_global_nvidia_nim_rate_limit.sql`](../../database/supabase/migrations/20260925044017_phase8_global_nvidia_nim_rate_limit.sql)
- [`database/supabase/migrations/20260925044225_phase8_lambda_worker_lease_window.sql`](../../database/supabase/migrations/20260925044225_phase8_lambda_worker_lease_window.sql)
- [`database/supabase/migrations/20260925052737_phase8_targeted_queue_job_claim.sql`](../../database/supabase/migrations/20260925052737_phase8_targeted_queue_job_claim.sql)
- [`database/supabase/migrations/20260925054253_phase8_processing_lease_window_platform_neutral.sql`](../../database/supabase/migrations/20260925054253_phase8_processing_lease_window_platform_neutral.sql)
- [`database/supabase/migrations/20260925060645_phase8_processing_lease_window_15m.sql`](../../database/supabase/migrations/20260925060645_phase8_processing_lease_window_15m.sql)
- [`database/supabase/migrations/20260925073146_phase8_runtime_advisor_cleanup.sql`](../../database/supabase/migrations/20260925073146_phase8_runtime_advisor_cleanup.sql)
- [`database/supabase/migrations/20260925111726_phase8_processing_lease_refresh.sql`](../../database/supabase/migrations/20260925111726_phase8_processing_lease_refresh.sql)
- [`database/supabase/migrations/20260925111801_phase8_nvidia_rate_events_acl.sql`](../../database/supabase/migrations/20260925111801_phase8_nvidia_rate_events_acl.sql)
- [`database/supabase/migrations/20260925112451_phase8_free_billing_entitlements.sql`](../../database/supabase/migrations/20260925112451_phase8_free_billing_entitlements.sql)
- [`database/supabase/migrations/20260925113251_phase8_enable_monetization.sql`](../../database/supabase/migrations/20260925113251_phase8_enable_monetization.sql)
- [`database/supabase/migrations/20260925141901_ca_workspace_creation.sql`](../../database/supabase/migrations/20260925141901_ca_workspace_creation.sql)
- [`database/supabase/migrations/20260926041547_ensure_personal_workspace.sql`](../../database/supabase/migrations/20260926041547_ensure_personal_workspace.sql)
- [`database/supabase/migrations/20260926042718_restore_rls_helper_execute.sql`](../../database/supabase/migrations/20260926042718_restore_rls_helper_execute.sql)
- [`database/supabase/migrations/20260926043238_restore_ca_rls_helpers.sql`](../../database/supabase/migrations/20260926043238_restore_ca_rls_helpers.sql)
- [`database/supabase/migrations/20260926043332_restore_invitation_rpc.sql`](../../database/supabase/migrations/20260926043332_restore_invitation_rpc.sql)
- [`database/supabase/migrations/20260926050632_processing_dispatch_tokens.sql`](../../database/supabase/migrations/20260926050632_processing_dispatch_tokens.sql)
- [`database/supabase/migrations/20260926101625_finalize_transaction_direction_enum.sql`](../../database/supabase/migrations/20260926101625_finalize_transaction_direction_enum.sql)
- [`database/supabase/migrations/20260926153844_transaction_identity_audit_fields.sql`](../../database/supabase/migrations/20260926153844_transaction_identity_audit_fields.sql)
- [`database/supabase/migrations/20260926162814_transaction_extraction_audit_fields.sql`](../../database/supabase/migrations/20260926162814_transaction_extraction_audit_fields.sql)
- [`database/supabase/migrations/20260927044508_merchant_quality_and_confidence.sql`](../../database/supabase/migrations/20260927044508_merchant_quality_and_confidence.sql)
- [`database/supabase/migrations/20260927052404_category_quality_and_taxonomy.sql`](../../database/supabase/migrations/20260927052404_category_quality_and_taxonomy.sql)
- [`database/supabase/migrations/20260927100300_extraction_pipeline_traceability.sql`](../../database/supabase/migrations/20260927100300_extraction_pipeline_traceability.sql)
- [`database/supabase/migrations/20260928185651_extraction_pipeline_traceability.sql`](../../database/supabase/migrations/20260928185651_extraction_pipeline_traceability.sql)
- [`database/supabase/migrations/20260928185655_durable_usage_and_access.sql`](../../database/supabase/migrations/20260928185655_durable_usage_and_access.sql)
- [`database/supabase/migrations/20260928185659_signup_consent.sql`](../../database/supabase/migrations/20260928185659_signup_consent.sql)
- [`database/supabase/migrations/20260928185704_api_rate_limits.sql`](../../database/supabase/migrations/20260928185704_api_rate_limits.sql)
- [`database/supabase/migrations/20260928185708_fenced_processing_finalization.sql`](../../database/supabase/migrations/20260928185708_fenced_processing_finalization.sql)
- [`database/supabase/migrations/20260928185713_analytics.sql`](../../database/supabase/migrations/20260928185713_analytics.sql)
- [`database/supabase/migrations/20260928185717_export_snapshot.sql`](../../database/supabase/migrations/20260928185717_export_snapshot.sql)
- [`database/supabase/migrations/20260928185727_scope_and_capacity.sql`](../../database/supabase/migrations/20260928185727_scope_and_capacity.sql)
- [`database/supabase/migrations/20260928185731_provider_rate_limit.sql`](../../database/supabase/migrations/20260928185731_provider_rate_limit.sql)
- [`database/supabase/migrations/20260928185735_atomic_billing_webhooks.sql`](../../database/supabase/migrations/20260928185735_atomic_billing_webhooks.sql)
- [`database/supabase/migrations/20260928185740_support_requests.sql`](../../database/supabase/migrations/20260928185740_support_requests.sql)
- [`database/supabase/migrations/20260928185744_billing_catalog.sql`](../../database/supabase/migrations/20260928185744_billing_catalog.sql)
- [`database/supabase/migrations/20260928185750_ca_integrity.sql`](../../database/supabase/migrations/20260928185750_ca_integrity.sql)
- [`database/supabase/migrations/20260928185754_exhausted_worker_claims.sql`](../../database/supabase/migrations/20260928185754_exhausted_worker_claims.sql)
- [`database/supabase/migrations/20260928185803_reference_and_grant_hardening.sql`](../../database/supabase/migrations/20260928185803_reference_and_grant_hardening.sql)
- [`database/supabase/migrations/20260928185810_durable_processing_continuations.sql`](../../database/supabase/migrations/20260928185810_durable_processing_continuations.sql)
- [`database/supabase/migrations/20260928185815_durable_upload_preparation.sql`](../../database/supabase/migrations/20260928185815_durable_upload_preparation.sql)
- [`database/supabase/migrations/20260928185819_personal_planning_workflows.sql`](../../database/supabase/migrations/20260928185819_personal_planning_workflows.sql)
- [`database/supabase/migrations/20260928185824_ca_team_identity.sql`](../../database/supabase/migrations/20260928185824_ca_team_identity.sql)
- [`database/supabase/migrations/20260928185828_ca_team_member_removal.sql`](../../database/supabase/migrations/20260928185828_ca_team_member_removal.sql)
- [`database/supabase/migrations/20260928185831_async_exports.sql`](../../database/supabase/migrations/20260928185831_async_exports.sql)
- [`database/supabase/migrations/20260928190116_advisor_security_cleanup.sql`](../../database/supabase/migrations/20260928190116_advisor_security_cleanup.sql)
- [`database/supabase/migrations/20260928190710_cover_new_foreign_keys.sql`](../../database/supabase/migrations/20260928190710_cover_new_foreign_keys.sql)
- [`database/supabase/migrations/20260928190811_policy_consolidation.sql`](../../database/supabase/migrations/20260928190811_policy_consolidation.sql)
- [`database/supabase/migrations/20260928191748_ca_usage_rpc_hardening.sql`](../../database/supabase/migrations/20260928191748_ca_usage_rpc_hardening.sql)
- [`database/supabase/migrations/20260928192500_ca_metadata_rls_hardening.sql`](../../database/supabase/migrations/20260928192500_ca_metadata_rls_hardening.sql)
- [`database/supabase/migrations/20260928192724_mutation_grant_hardening.sql`](../../database/supabase/migrations/20260928192724_mutation_grant_hardening.sql)
- [`database/supabase/migrations/20260929043800_workspace_member_write_lockdown.sql`](../../database/supabase/migrations/20260929043800_workspace_member_write_lockdown.sql)
- [`database/supabase/migrations/20260929044004_residual_mutation_acl_cleanup.sql`](../../database/supabase/migrations/20260929044004_residual_mutation_acl_cleanup.sql)
- [`database/supabase/migrations/20260930164647_fix_processing_claim_terminal_enum_comparison.sql`](../../database/supabase/migrations/20260930164647_fix_processing_claim_terminal_enum_comparison.sql)
- [`database/supabase/migrations/20260930190129_ca_grade_transaction_name_evidence_persistence.sql`](../../database/supabase/migrations/20260930190129_ca_grade_transaction_name_evidence_persistence.sql)
- [`database/supabase/migrations/20261001033312_ca_grade_transaction_evidence_and_required_ai.sql`](../../database/supabase/migrations/20261001033312_ca_grade_transaction_evidence_and_required_ai.sql)
- [`database/supabase/migrations/20261001034404_fix_statement_delete_storage_policy.sql`](../../database/supabase/migrations/20261001034404_fix_statement_delete_storage_policy.sql)
- [`database/supabase/migrations/20261001041810_allow_row_corroboration_merchant_name_source.sql`](../../database/supabase/migrations/20261001041810_allow_row_corroboration_merchant_name_source.sql)
- [`database/supabase/migrations/20261001115714_transaction_edit_rpc_and_api_surface_hardening.sql`](../../database/supabase/migrations/20261001115714_transaction_edit_rpc_and_api_surface_hardening.sql)
- [`database/supabase/migrations/20261001120705_ca_team_assignment_rpc.sql`](../../database/supabase/migrations/20261001120705_ca_team_assignment_rpc.sql)
- [`database/supabase/migrations/20261001121332_secure_postgres_default_privileges.sql`](../../database/supabase/migrations/20261001121332_secure_postgres_default_privileges.sql)
- [`database/supabase/migrations/20261002191704_allow_scoped_audit_insert.sql`](../../database/supabase/migrations/20261002191704_allow_scoped_audit_insert.sql)
- [`database/supabase/migrations/20261002192407_enable_locked_pg_net_for_processing_recovery.sql`](../../database/supabase/migrations/20261002192407_enable_locked_pg_net_for_processing_recovery.sql)
- [`database/supabase/migrations/20261003052747_clear_stale_processing_errors.sql`](../../database/supabase/migrations/20261003052747_clear_stale_processing_errors.sql)
- [`database/supabase/migrations/20261004093949_restore_general_api_quota.sql`](../../database/supabase/migrations/20261004093949_restore_general_api_quota.sql)
- [`database/supabase/migrations/20261004101127_fix_ca_workspace_owner_role.sql`](../../database/supabase/migrations/20261004101127_fix_ca_workspace_owner_role.sql)
- [`database/supabase/migrations/20261004101453_atomic_ca_workspace_creation.sql`](../../database/supabase/migrations/20261004101453_atomic_ca_workspace_creation.sql)
- [`database/supabase/migrations/20261004101950_fix_ca_client_insert_returning.sql`](../../database/supabase/migrations/20261004101950_fix_ca_client_insert_returning.sql)
- [`database/supabase/migrations/20261004103643_recurring_currency_type.sql`](../../database/supabase/migrations/20261004103643_recurring_currency_type.sql)
- [`database/supabase/migrations/20261004170746_export_worker_least_privilege.sql`](../../database/supabase/migrations/20261004170746_export_worker_least_privilege.sql)
- [`database/supabase/migrations/20261005060718_audited_monthly_quota_reset.sql`](../../database/supabase/migrations/20261005060718_audited_monthly_quota_reset.sql)
- [`database/supabase/migrations/20261005114720_retire_requests_and_invitations.sql`](../../database/supabase/migrations/20261005114720_retire_requests_and_invitations.sql)
- [`database/supabase/migrations/20261005171147_review_accounting_workflows.sql`](../../database/supabase/migrations/20261005171147_review_accounting_workflows.sql)
- [`database/supabase/migrations/20261005171149_personal_planning_and_cashflow.sql`](../../database/supabase/migrations/20261005171149_personal_planning_and_cashflow.sql)
- [`database/supabase/migrations/20261006042850_protect_client_delete_links.sql`](../../database/supabase/migrations/20261006042850_protect_client_delete_links.sql)
- [`database/supabase/migrations/20261006051243_cascade_ca_client_deletion.sql`](../../database/supabase/migrations/20261006051243_cascade_ca_client_deletion.sql)
- [`database/supabase/migrations/20261006051506_scoped_client_export_storage.sql`](../../database/supabase/migrations/20261006051506_scoped_client_export_storage.sql)
- [`database/supabase/migrations/20261006052212_fix_audit_log_insert_grant.sql`](../../database/supabase/migrations/20261006052212_fix_audit_log_insert_grant.sql)
- [`database/supabase/migrations/20261006054320_optimize_personal_planning_rls_initplan.sql`](../../database/supabase/migrations/20261006054320_optimize_personal_planning_rls_initplan.sql)
- [`database/supabase/migrations/20261006054444_cover_review_planning_foreign_keys.sql`](../../database/supabase/migrations/20261006054444_cover_review_planning_foreign_keys.sql)
- [`database/supabase/migrations/20261006055823_separate_personal_ca_upload_quotas.sql`](../../database/supabase/migrations/20261006055823_separate_personal_ca_upload_quotas.sql)
- [`database/supabase/migrations/20261006133851_cleanup_processing_regression_fixture.sql`](../../database/supabase/migrations/20261006133851_cleanup_processing_regression_fixture.sql)
- [`database/supabase/migrations/20261006172142_reconcile_razorpay_refunds.sql`](../../database/supabase/migrations/20261006172142_reconcile_razorpay_refunds.sql)
- [`database/supabase/migrations/20261006195924_statement_intelligence_v16.sql`](../../database/supabase/migrations/20261006195924_statement_intelligence_v16.sql)
- [`database/supabase/migrations/20261006195959_statement_format_telemetry_lockdown.sql`](../../database/supabase/migrations/20261006195959_statement_format_telemetry_lockdown.sql)
- [`database/supabase/migrations/20261009063326_isolated_ca_workspace_lifecycle.sql`](../../database/supabase/migrations/20261009063326_isolated_ca_workspace_lifecycle.sql)
- [`database/supabase/migrations/20261009184518_bounded_processing_leases.sql`](../../database/supabase/migrations/20261009184518_bounded_processing_leases.sql)
- [`database/supabase/migrations/20261009191941_validated_enrichment_coverage.sql`](../../database/supabase/migrations/20261009191941_validated_enrichment_coverage.sql)
- [`database/supabase/migrations/20261010043023_synchronize_corrected_counterparty_labels.sql`](../../database/supabase/migrations/20261010043023_synchronize_corrected_counterparty_labels.sql)
- [`database/supabase/migrations/20261010071908_india_policy_and_processing_consent.sql`](../../database/supabase/migrations/20261010071908_india_policy_and_processing_consent.sql)
- [`database/supabase/migrations/20261010110013_legal_evidence_boundaries.sql`](../../database/supabase/migrations/20261010110013_legal_evidence_boundaries.sql)
- [`database/supabase/migrations/20261010120630_cloudflare_ai_cutover.sql`](../../database/supabase/migrations/20261010120630_cloudflare_ai_cutover.sql)
- [`database/supabase/migrations/20261010181551_personal_advanced_rules_entitlement_snapshots.sql`](../../database/supabase/migrations/20261010181551_personal_advanced_rules_entitlement_snapshots.sql)
- [`database/supabase/migrations/20261010182014_consolidate_personal_and_ca_rule_policies.sql`](../../database/supabase/migrations/20261010182014_consolidate_personal_and_ca_rule_policies.sql)
- [`database/supabase/migrations/20261011055828_ca_invoice_matching_20261011090000.sql`](../../database/supabase/migrations/20261011055828_ca_invoice_matching_20261011090000.sql)
- [`database/supabase/migrations/20261011062203_scheduled_exports_20261011130000.sql`](../../database/supabase/migrations/20261011062203_scheduled_exports_20261011130000.sql)
- [`database/supabase/migrations/20261011120344_retire_personal_rules_and_ca_team_20261011183000.sql`](../../database/supabase/migrations/20261011120344_retire_personal_rules_and_ca_team_20261011183000.sql)
- [`database/supabase/migrations/20261011131725_account_overview_support_threads_20261011160000.sql`](../../database/supabase/migrations/20261011131725_account_overview_support_threads_20261011160000.sql)
- [`database/supabase/migrations/20261011135448_single_platform_admin_20261011190000.sql`](../../database/supabase/migrations/20261011135448_single_platform_admin_20261011190000.sql)
- [`database/supabase/migrations/20261011181443_legal_policy_version_20261011.sql`](../../database/supabase/migrations/20261011181443_legal_policy_version_20261011.sql)
- [`database/supabase/migrations/20261011181609_signup_adult_confirmation_hardening.sql`](../../database/supabase/migrations/20261011181609_signup_adult_confirmation_hardening.sql)
- [`database/supabase/migrations/20261012052419_qwen3_financial_finalization.sql`](../../database/supabase/migrations/20261012052419_qwen3_financial_finalization.sql)
- [`database/supabase/migrations/20261012055411_security_event_retention.sql`](../../database/supabase/migrations/20261012055411_security_event_retention.sql)
- [`database/supabase/migrations/20261012162425_layered_statement_processing_notice_20261012.sql`](../../database/supabase/migrations/20261012162425_layered_statement_processing_notice_20261012.sql)
- [`database/supabase/migrations/20261012172023_upload_action_processing_request_20261012.sql`](../../database/supabase/migrations/20261012172023_upload_action_processing_request_20261012.sql)
- [`database/supabase/migrations/20261013043320_gate_ca_ledger_allocations_20261013.sql`](../../database/supabase/migrations/20261013043320_gate_ca_ledger_allocations_20261013.sql)
- [`database/supabase/migrations/20261013043935_commercial_catalog_v2_prices_20261013.sql`](../../database/supabase/migrations/20261013043935_commercial_catalog_v2_prices_20261013.sql)
- [`database/supabase/migrations/20261013044021_commercial_personal_account_caps_v2_20261013.sql`](../../database/supabase/migrations/20261013044021_commercial_personal_account_caps_v2_20261013.sql)
- [`database/supabase/migrations/20261013044044_commercial_remove_unverified_accounting_promises_v2_20261013.sql`](../../database/supabase/migrations/20261013044044_commercial_remove_unverified_accounting_promises_v2_20261013.sql)
- [`database/supabase/migrations/20261013155233_ca_uploader_processing_dispatch_parity.sql`](../../database/supabase/migrations/20261013155233_ca_uploader_processing_dispatch_parity.sql)
- [`database/supabase/migrations/20261013180451_legal_policy_consent_20261013.sql`](../../database/supabase/migrations/20261013180451_legal_policy_consent_20261013.sql)
- [`database/supabase/migrations/20261015160655_successful_statement_source_cleanup.sql`](../../database/supabase/migrations/20261015160655_successful_statement_source_cleanup.sql)
- [`database/supabase/migrations/20261015160703_source_deletion_policy_versions.sql`](../../database/supabase/migrations/20261015160703_source_deletion_policy_versions.sql)
- [`database/supabase/migrations/20261017053619_billing_webhook_refund_ordering.sql`](../../database/supabase/migrations/20261017053619_billing_webhook_refund_ordering.sql)
- [`database/supabase/migrations/20261018125628_prevent_subscription_auth_regression.sql`](../../database/supabase/migrations/20261018125628_prevent_subscription_auth_regression.sql)
- [`database/supabase/migrations/20261019124138_scheduled_export_entitlement_enforcement.sql`](../../database/supabase/migrations/20261019124138_scheduled_export_entitlement_enforcement.sql)
- [`database/supabase/migrations/20261019130138_account_analytics_source_currencies.sql`](../../database/supabase/migrations/20261019130138_account_analytics_source_currencies.sql)
- [`database/supabase/migrations/20261019174850_verify_client_export_cleanup.sql`](../../database/supabase/migrations/20261019174850_verify_client_export_cleanup.sql)
- [`database/supabase/migrations/20261020101027_security_retention_health.sql`](../../database/supabase/migrations/20261020101027_security_retention_health.sql)
- [`database/supabase/migrations/20261020110103_processing_dispatch_current_access.sql`](../../database/supabase/migrations/20261020110103_processing_dispatch_current_access.sql)
- [`database/supabase/migrations/20261021142245_allow_workspace_rule_provenance.sql`](../../database/supabase/migrations/20261021142245_allow_workspace_rule_provenance.sql)
- [`database/supabase/migrations/20261022165747_final_audit_foreign_key_indexes.sql`](../../database/supabase/migrations/20261022165747_final_audit_foreign_key_indexes.sql)
- [`database/supabase/migrations/20261023033839_native_statement_uploads.sql`](../../database/supabase/migrations/20261023033839_native_statement_uploads.sql)
- [`database/supabase/migrations/20261023042443_global_policy_versions.sql`](../../database/supabase/migrations/20261023042443_global_policy_versions.sql)
- [`database/supabase/migrations/20261024094446_statement_transaction_export.sql`](../../database/supabase/migrations/20261024094446_statement_transaction_export.sql)
- [`database/supabase/migrations/20261024210656_branded_transactional_notifications.sql`](../../database/supabase/migrations/20261024210656_branded_transactional_notifications.sql)
- [`database/supabase/migrations/20261028182844_deferred_provider_backoff.sql`](../../database/supabase/migrations/20261028182844_deferred_provider_backoff.sql)
- [`database/supabase/migrations/20261028185151_service_only_security_documentation.sql`](../../database/supabase/migrations/20261028185151_service_only_security_documentation.sql)
- [`database/supabase/migrations/20261029040951_consented_format_support_uploads.sql`](../../database/supabase/migrations/20261029040951_consented_format_support_uploads.sql)
- [`database/supabase/migrations/20261029051318_partial_date_completion_drafts.sql`](../../database/supabase/migrations/20261029051318_partial_date_completion_drafts.sql)
- [`database/supabase/migrations/20261029054201_statement_format_diagnostics.sql`](../../database/supabase/migrations/20261029054201_statement_format_diagnostics.sql)
- [`database/supabase/migrations/20261101094630_phase1_financial_precision.sql`](../../database/supabase/migrations/20261101094630_phase1_financial_precision.sql)
- [`database/supabase/migrations/20261101094753_phase3_cleanup_recovery.sql`](../../database/supabase/migrations/20261101094753_phase3_cleanup_recovery.sql)
- [`database/supabase/migrations/20261101094800_phase3_retention_notice.sql`](../../database/supabase/migrations/20261101094800_phase3_retention_notice.sql)
- [`database/supabase/migrations/20261102072825_graded_statement_review.sql`](../../database/supabase/migrations/20261102072825_graded_statement_review.sql)
- [`database/supabase/migrations/20261104141412_statement_upload_allowance.sql`](../../database/supabase/migrations/20261104141412_statement_upload_allowance.sql)
- [`database/supabase/migrations/20261104165715_account_scoped_analytics.sql`](../../database/supabase/migrations/20261104165715_account_scoped_analytics.sql)
- [`database/supabase/migrations/20261110100515_standalone_statement_processing.sql`](../../database/supabase/migrations/20261110100515_standalone_statement_processing.sql)
- [`database/supabase/migrations/20261111061308_finalize_modal_processing_job.sql`](../../database/supabase/migrations/20261111061308_finalize_modal_processing_job.sql)
- [`database/supabase/migrations/20261111124533_finalize_modal_native_import.sql`](../../database/supabase/migrations/20261111124533_finalize_modal_native_import.sql)
- [`database/supabase/migrations/20261111124542_extend_modal_pdf_page_limit.sql`](../../database/supabase/migrations/20261111124542_extend_modal_pdf_page_limit.sql)
- [`database/supabase/migrations/20261112043343_restrict_transaction_review_updates.sql`](../../database/supabase/migrations/20261112043343_restrict_transaction_review_updates.sql)
- [`database/supabase/migrations/20261112165854_private_statement_markdown.sql`](../../database/supabase/migrations/20261112165854_private_statement_markdown.sql)
- [`database/supabase/migrations/20261112172915_modal_pdf_date_review.sql`](../../database/supabase/migrations/20261112172915_modal_pdf_date_review.sql)
- [`database/supabase/migrations/20261112173715_modal_ca_transaction_labels.sql`](../../database/supabase/migrations/20261112173715_modal_ca_transaction_labels.sql)
- [`database/supabase/migrations/20261113160952_protect_ca_client_deletion_lifecycle.sql`](../../database/supabase/migrations/20261113160952_protect_ca_client_deletion_lifecycle.sql)
- [`database/supabase/migrations/20261114075207_preserve_modal_statement_details.sql`](../../database/supabase/migrations/20261114075207_preserve_modal_statement_details.sql)
- [`database/supabase/migrations/20261114094230_shared_transaction_description_enrichment.sql`](../../database/supabase/migrations/20261114094230_shared_transaction_description_enrichment.sql)
- [`database/supabase/migrations/20261114124758_gemma_indian_transaction_descriptions.sql`](../../database/supabase/migrations/20261114124758_gemma_indian_transaction_descriptions.sql)
- [`database/supabase/migrations/20261114132240_deposit_and_card_narration.sql`](../../database/supabase/migrations/20261114132240_deposit_and_card_narration.sql)
- [`database/supabase/migrations/20261115074124_verify_modal_statements_without_running_balances.sql`](../../database/supabase/migrations/20261115074124_verify_modal_statements_without_running_balances.sql)
- [`database/supabase/migrations/20261115164742_finalize_modal_graded_ocr_review.sql`](../../database/supabase/migrations/20261115164742_finalize_modal_graded_ocr_review.sql)
- [`database/supabase/migrations/20261121062907_finalize_cloudflare_statement.sql`](../../database/supabase/migrations/20261121062907_finalize_cloudflare_statement.sql)

</details>

<details>
<summary>supabase (1)</summary>

- [`supabase/migration-policy.json`](../../supabase/migration-policy.json)

</details>

<details>
<summary>supabase/migrations (128)</summary>

- [`supabase/migrations/20260924000000_ca_workspace_collaboration.sql`](../../supabase/migrations/20260924000000_ca_workspace_collaboration.sql)
- [`supabase/migrations/20260924000100_phase7_rls_hardening.sql`](../../supabase/migrations/20260924000100_phase7_rls_hardening.sql)
- [`supabase/migrations/20260924000101_phase7_storage_rls.sql`](../../supabase/migrations/20260924000101_phase7_storage_rls.sql)
- [`supabase/migrations/20260924000102_phase7_webhook_retry_state.sql`](../../supabase/migrations/20260924000102_phase7_webhook_retry_state.sql)
- [`supabase/migrations/20260924183333_20260924000200_phase7_upload_quota.sql`](../../supabase/migrations/20260924183333_20260924000200_phase7_upload_quota.sql)
- [`supabase/migrations/20260924183336_20260924000201_phase7_upload_quota_race_hardening.sql`](../../supabase/migrations/20260924183336_20260924000201_phase7_upload_quota_race_hardening.sql)
- [`supabase/migrations/20260924183340_20260924000300_phase7_final_auth_hardening.sql`](../../supabase/migrations/20260924183340_20260924000300_phase7_final_auth_hardening.sql)
- [`supabase/migrations/20260924183345_20260924000301_phase7_payg_idempotency.sql`](../../supabase/migrations/20260924183345_20260924000301_phase7_payg_idempotency.sql)
- [`supabase/migrations/20260924183349_20260924000302_phase7_payg_insert_rls.sql`](../../supabase/migrations/20260924183349_20260924000302_phase7_payg_insert_rls.sql)
- [`supabase/migrations/20260925000100_phase8_phase7_security_indexes.sql`](../../supabase/migrations/20260925000100_phase8_phase7_security_indexes.sql)
- [`supabase/migrations/20260925000200_phase8_async_processing_worker_hardening.sql`](../../supabase/migrations/20260925000200_phase8_async_processing_worker_hardening.sql)
- [`supabase/migrations/20260925001000_phase8_processing_lease_window_15m.sql`](../../supabase/migrations/20260925001000_phase8_processing_lease_window_15m.sql)
- [`supabase/migrations/20260925001100_phase8_runtime_advisor_cleanup.sql`](../../supabase/migrations/20260925001100_phase8_runtime_advisor_cleanup.sql)
- [`supabase/migrations/20260925002000_phase8_processing_lease_refresh.sql`](../../supabase/migrations/20260925002000_phase8_processing_lease_refresh.sql)
- [`supabase/migrations/20260925002100_phase8_nvidia_rate_events_acl.sql`](../../supabase/migrations/20260925002100_phase8_nvidia_rate_events_acl.sql)
- [`supabase/migrations/20260925003000_phase8_free_billing_entitlements.sql`](../../supabase/migrations/20260925003000_phase8_free_billing_entitlements.sql)
- [`supabase/migrations/20260925004000_phase8_enable_monetization.sql`](../../supabase/migrations/20260925004000_phase8_enable_monetization.sql)
- [`supabase/migrations/20260925004100_phase8_billing_lifecycle_hardening.sql`](../../supabase/migrations/20260925004100_phase8_billing_lifecycle_hardening.sql)
- [`supabase/migrations/20260925120000_phase8_restrict_entitlement_rpc.sql`](../../supabase/migrations/20260925120000_phase8_restrict_entitlement_rpc.sql)
- [`supabase/migrations/20260925124500_phase8_final_free_policy_and_global_upload_quota.sql`](../../supabase/migrations/20260925124500_phase8_final_free_policy_and_global_upload_quota.sql)
- [`supabase/migrations/20260925141901_ca_workspace_creation.sql`](../../supabase/migrations/20260925141901_ca_workspace_creation.sql)
- [`supabase/migrations/20260926041547_ensure_personal_workspace.sql`](../../supabase/migrations/20260926041547_ensure_personal_workspace.sql)
- [`supabase/migrations/20260926042718_restore_rls_helper_execute.sql`](../../supabase/migrations/20260926042718_restore_rls_helper_execute.sql)
- [`supabase/migrations/20260926043238_restore_ca_rls_helpers.sql`](../../supabase/migrations/20260926043238_restore_ca_rls_helpers.sql)
- [`supabase/migrations/20260926043332_restore_invitation_rpc.sql`](../../supabase/migrations/20260926043332_restore_invitation_rpc.sql)
- [`supabase/migrations/20260926054000_processing_dispatch_tokens.sql`](../../supabase/migrations/20260926054000_processing_dispatch_tokens.sql)
- [`supabase/migrations/20260926101600_finalize_transaction_direction_enum.sql`](../../supabase/migrations/20260926101600_finalize_transaction_direction_enum.sql)
- [`supabase/migrations/20260926173000_transaction_identity_audit_fields.sql`](../../supabase/migrations/20260926173000_transaction_identity_audit_fields.sql)
- [`supabase/migrations/20260926202000_transaction_extraction_audit_fields.sql`](../../supabase/migrations/20260926202000_transaction_extraction_audit_fields.sql)
- [`supabase/migrations/20260927052000_merchant_quality_and_confidence.sql`](../../supabase/migrations/20260927052000_merchant_quality_and_confidence.sql)
- [`supabase/migrations/20260927084500_category_quality_and_taxonomy.sql`](../../supabase/migrations/20260927084500_category_quality_and_taxonomy.sql)
- [`supabase/migrations/20260927143000_extraction_pipeline_traceability.sql`](../../supabase/migrations/20260927143000_extraction_pipeline_traceability.sql)
- [`supabase/migrations/20260927160000_durable_usage_and_access.sql`](../../supabase/migrations/20260927160000_durable_usage_and_access.sql)
- [`supabase/migrations/20260927161000_signup_consent.sql`](../../supabase/migrations/20260927161000_signup_consent.sql)
- [`supabase/migrations/20260927162000_api_rate_limits.sql`](../../supabase/migrations/20260927162000_api_rate_limits.sql)
- [`supabase/migrations/20260927163000_fenced_processing_finalization.sql`](../../supabase/migrations/20260927163000_fenced_processing_finalization.sql)
- [`supabase/migrations/20260927164000_analytics.sql`](../../supabase/migrations/20260927164000_analytics.sql)
- [`supabase/migrations/20260927165000_export_snapshot.sql`](../../supabase/migrations/20260927165000_export_snapshot.sql)
- [`supabase/migrations/20260927166000_scope_and_capacity.sql`](../../supabase/migrations/20260927166000_scope_and_capacity.sql)
- [`supabase/migrations/20260927167000_provider_rate_limit.sql`](../../supabase/migrations/20260927167000_provider_rate_limit.sql)
- [`supabase/migrations/20260927168000_atomic_billing_webhooks.sql`](../../supabase/migrations/20260927168000_atomic_billing_webhooks.sql)
- [`supabase/migrations/20260927169000_support_requests.sql`](../../supabase/migrations/20260927169000_support_requests.sql)
- [`supabase/migrations/20260927169500_billing_catalog.sql`](../../supabase/migrations/20260927169500_billing_catalog.sql)
- [`supabase/migrations/20260927170000_ca_integrity.sql`](../../supabase/migrations/20260927170000_ca_integrity.sql)
- [`supabase/migrations/20260927171000_exhausted_worker_claims.sql`](../../supabase/migrations/20260927171000_exhausted_worker_claims.sql)
- [`supabase/migrations/20260927172000_reference_and_grant_hardening.sql`](../../supabase/migrations/20260927172000_reference_and_grant_hardening.sql)
- [`supabase/migrations/20260927173000_durable_processing_continuations.sql`](../../supabase/migrations/20260927173000_durable_processing_continuations.sql)
- [`supabase/migrations/20260927174000_durable_upload_preparation.sql`](../../supabase/migrations/20260927174000_durable_upload_preparation.sql)
- [`supabase/migrations/20260927175000_personal_planning_workflows.sql`](../../supabase/migrations/20260927175000_personal_planning_workflows.sql)
- [`supabase/migrations/20260927176000_ca_team_identity.sql`](../../supabase/migrations/20260927176000_ca_team_identity.sql)
- [`supabase/migrations/20260927177000_ca_team_member_removal.sql`](../../supabase/migrations/20260927177000_ca_team_member_removal.sql)
- [`supabase/migrations/20260927178000_async_exports.sql`](../../supabase/migrations/20260927178000_async_exports.sql)
- [`supabase/migrations/20260927179000_advisor_security_cleanup.sql`](../../supabase/migrations/20260927179000_advisor_security_cleanup.sql)
- [`supabase/migrations/20260927180000_cover_new_foreign_keys.sql`](../../supabase/migrations/20260927180000_cover_new_foreign_keys.sql)
- [`supabase/migrations/20260927181000_policy_consolidation.sql`](../../supabase/migrations/20260927181000_policy_consolidation.sql)
- [`supabase/migrations/20260927182000_ca_usage_rpc_hardening.sql`](../../supabase/migrations/20260927182000_ca_usage_rpc_hardening.sql)
- [`supabase/migrations/20260927183000_ca_metadata_rls_hardening.sql`](../../supabase/migrations/20260927183000_ca_metadata_rls_hardening.sql)
- [`supabase/migrations/20260927184000_mutation_grant_hardening.sql`](../../supabase/migrations/20260927184000_mutation_grant_hardening.sql)
- [`supabase/migrations/20260927185000_workspace_member_write_lockdown.sql`](../../supabase/migrations/20260927185000_workspace_member_write_lockdown.sql)
- [`supabase/migrations/20260927186000_residual_mutation_acl_cleanup.sql`](../../supabase/migrations/20260927186000_residual_mutation_acl_cleanup.sql)
- [`supabase/migrations/20260930170000_fix_processing_claim_terminal_enum_comparison.sql`](../../supabase/migrations/20260930170000_fix_processing_claim_terminal_enum_comparison.sql)
- [`supabase/migrations/20261001034500_fix_statement_delete_storage_policy.sql`](../../supabase/migrations/20261001034500_fix_statement_delete_storage_policy.sql)
- [`supabase/migrations/20261001053000_transaction_edit_rpc_and_api_surface_hardening.sql`](../../supabase/migrations/20261001053000_transaction_edit_rpc_and_api_surface_hardening.sql)
- [`supabase/migrations/20261001122000_ca_team_assignment_rpc.sql`](../../supabase/migrations/20261001122000_ca_team_assignment_rpc.sql)
- [`supabase/migrations/20261001122500_secure_postgres_default_privileges.sql`](../../supabase/migrations/20261001122500_secure_postgres_default_privileges.sql)
- [`supabase/migrations/20261002043000_allow_ai_humanized_merchant_source.sql`](../../supabase/migrations/20261002043000_allow_ai_humanized_merchant_source.sql)
- [`supabase/migrations/20261002191704_allow_scoped_audit_insert.sql`](../../supabase/migrations/20261002191704_allow_scoped_audit_insert.sql)
- [`supabase/migrations/20261003053000_clear_stale_processing_errors.sql`](../../supabase/migrations/20261003053000_clear_stale_processing_errors.sql)
- [`supabase/migrations/20261003073500_activate_billing_catalog_after_provider_sync.sql`](../../supabase/migrations/20261003073500_activate_billing_catalog_after_provider_sync.sql)
- [`supabase/migrations/20261003102000_commercial_entitlement_hardening.sql`](../../supabase/migrations/20261003102000_commercial_entitlement_hardening.sql)
- [`supabase/migrations/20261003103500_close_collaboration_downgrade_gaps.sql`](../../supabase/migrations/20261003103500_close_collaboration_downgrade_gaps.sql)
- [`supabase/migrations/20261003121500_fix_analytics_and_review_persistence.sql`](../../supabase/migrations/20261003121500_fix_analytics_and_review_persistence.sql)
- [`supabase/migrations/20261003122000_fix_transaction_review_patch_validation.sql`](../../supabase/migrations/20261003122000_fix_transaction_review_patch_validation.sql)
- [`supabase/migrations/20261003124500_sync_annual_feature_entitlements.sql`](../../supabase/migrations/20261003124500_sync_annual_feature_entitlements.sql)
- [`supabase/migrations/20261003133000_feature_tier_enforcement.sql`](../../supabase/migrations/20261003133000_feature_tier_enforcement.sql)
- [`supabase/migrations/20261004172000_restore_general_api_quota.sql`](../../supabase/migrations/20261004172000_restore_general_api_quota.sql)
- [`supabase/migrations/20261004173500_fix_ca_workspace_owner_role.sql`](../../supabase/migrations/20261004173500_fix_ca_workspace_owner_role.sql)
- [`supabase/migrations/20261004175000_atomic_ca_workspace_creation.sql`](../../supabase/migrations/20261004175000_atomic_ca_workspace_creation.sql)
- [`supabase/migrations/20261004180500_fix_ca_client_insert_returning.sql`](../../supabase/migrations/20261004180500_fix_ca_client_insert_returning.sql)
- [`supabase/migrations/20261004182000_recurring_currency_type.sql`](../../supabase/migrations/20261004182000_recurring_currency_type.sql)
- [`supabase/migrations/20261004200000_export_worker_least_privilege.sql`](../../supabase/migrations/20261004200000_export_worker_least_privilege.sql)
- [`supabase/migrations/20261005063000_audited_monthly_quota_reset.sql`](../../supabase/migrations/20261005063000_audited_monthly_quota_reset.sql)
- [`supabase/migrations/20261005140000_retire_requests_and_invitations.sql`](../../supabase/migrations/20261005140000_retire_requests_and_invitations.sql)
- [`supabase/migrations/20261005183000_review_accounting_workflows.sql`](../../supabase/migrations/20261005183000_review_accounting_workflows.sql)
- [`supabase/migrations/20261005184000_personal_planning_and_cashflow.sql`](../../supabase/migrations/20261005184000_personal_planning_and_cashflow.sql)
- [`supabase/migrations/20261006042635_protect_client_delete_links.sql`](../../supabase/migrations/20261006042635_protect_client_delete_links.sql)
- [`supabase/migrations/20261006050102_cascade_ca_client_deletion.sql`](../../supabase/migrations/20261006050102_cascade_ca_client_deletion.sql)
- [`supabase/migrations/20261006051415_scoped_client_export_storage.sql`](../../supabase/migrations/20261006051415_scoped_client_export_storage.sql)
- [`supabase/migrations/20261006052030_fix_audit_log_insert_grant.sql`](../../supabase/migrations/20261006052030_fix_audit_log_insert_grant.sql)
- [`supabase/migrations/20261006054320_optimize_personal_planning_rls_initplan.sql`](../../supabase/migrations/20261006054320_optimize_personal_planning_rls_initplan.sql)
- [`supabase/migrations/20261006054444_cover_review_planning_foreign_keys.sql`](../../supabase/migrations/20261006054444_cover_review_planning_foreign_keys.sql)
- [`supabase/migrations/20261006060000_separate_personal_ca_upload_quotas.sql`](../../supabase/migrations/20261006060000_separate_personal_ca_upload_quotas.sql)
- [`supabase/migrations/20261006174500_reconcile_razorpay_refunds.sql`](../../supabase/migrations/20261006174500_reconcile_razorpay_refunds.sql)
- [`supabase/migrations/20261006191000_cleanup_processing_regression_fixture.sql`](../../supabase/migrations/20261006191000_cleanup_processing_regression_fixture.sql)
- [`supabase/migrations/20261009063326_isolated_ca_workspace_lifecycle.sql`](../../supabase/migrations/20261009063326_isolated_ca_workspace_lifecycle.sql)
- [`supabase/migrations/20261009190000_bounded_processing_leases.sql`](../../supabase/migrations/20261009190000_bounded_processing_leases.sql)
- [`supabase/migrations/20261009193000_validated_enrichment_coverage.sql`](../../supabase/migrations/20261009193000_validated_enrichment_coverage.sql)
- [`supabase/migrations/20261010040504_synchronize_corrected_counterparty_labels.sql`](../../supabase/migrations/20261010040504_synchronize_corrected_counterparty_labels.sql)
- [`supabase/migrations/20261010065537_india_policy_and_processing_consent.sql`](../../supabase/migrations/20261010065537_india_policy_and_processing_consent.sql)
- [`supabase/migrations/20261010110013_legal_evidence_boundaries.sql`](../../supabase/migrations/20261010110013_legal_evidence_boundaries.sql)
- [`supabase/migrations/20261010120630_cloudflare_ai_cutover.sql`](../../supabase/migrations/20261010120630_cloudflare_ai_cutover.sql)
- [`supabase/migrations/20261010180500_personal_advanced_rules.sql`](../../supabase/migrations/20261010180500_personal_advanced_rules.sql)
- [`supabase/migrations/20261010182500_consolidate_financial_rule_rls.sql`](../../supabase/migrations/20261010182500_consolidate_financial_rule_rls.sql)
- [`supabase/migrations/20261011090000_ca_invoice_matching.sql`](../../supabase/migrations/20261011090000_ca_invoice_matching.sql)
- [`supabase/migrations/20261011130000_scheduled_exports.sql`](../../supabase/migrations/20261011130000_scheduled_exports.sql)
- [`supabase/migrations/20261011160000_account_overview_support_threads.sql`](../../supabase/migrations/20261011160000_account_overview_support_threads.sql)
- [`supabase/migrations/20261011183000_retire_personal_rules_and_ca_team.sql`](../../supabase/migrations/20261011183000_retire_personal_rules_and_ca_team.sql)
- [`supabase/migrations/20261011190000_single_platform_admin.sql`](../../supabase/migrations/20261011190000_single_platform_admin.sql)
- [`supabase/migrations/20261011193000_legal_policy_version_20261011.sql`](../../supabase/migrations/20261011193000_legal_policy_version_20261011.sql)
- [`supabase/migrations/20261011193500_signup_adult_confirmation_hardening.sql`](../../supabase/migrations/20261011193500_signup_adult_confirmation_hardening.sql)
- [`supabase/migrations/20261012065000_qwen3_financial_finalization.sql`](../../supabase/migrations/20261012065000_qwen3_financial_finalization.sql)
- [`supabase/migrations/20261012074000_security_event_retention.sql`](../../supabase/migrations/20261012074000_security_event_retention.sql)
- [`supabase/migrations/20261012182000_layered_statement_processing_notice.sql`](../../supabase/migrations/20261012182000_layered_statement_processing_notice.sql)
- [`supabase/migrations/20261012195000_upload_action_processing_request.sql`](../../supabase/migrations/20261012195000_upload_action_processing_request.sql)
- [`supabase/migrations/20261013090000_gate_ca_ledger_allocations.sql`](../../supabase/migrations/20261013090000_gate_ca_ledger_allocations.sql)
- [`supabase/migrations/20261013115000_commercial_pricing_v2.sql`](../../supabase/migrations/20261013115000_commercial_pricing_v2.sql)
- [`supabase/migrations/20261013160000_ca_uploader_processing_dispatch_parity.sql`](../../supabase/migrations/20261013160000_ca_uploader_processing_dispatch_parity.sql)
- [`supabase/migrations/20261013184500_legal_policy_consent_20261013.sql`](../../supabase/migrations/20261013184500_legal_policy_consent_20261013.sql)
- [`supabase/migrations/20261015052233_successful_statement_source_cleanup.sql`](../../supabase/migrations/20261015052233_successful_statement_source_cleanup.sql)
- [`supabase/migrations/20261015052447_source_deletion_policy_versions.sql`](../../supabase/migrations/20261015052447_source_deletion_policy_versions.sql)
- [`supabase/migrations/20261017053619_billing_webhook_refund_ordering.sql`](../../supabase/migrations/20261017053619_billing_webhook_refund_ordering.sql)
- [`supabase/migrations/20261018125426_prevent_subscription_auth_regression.sql`](../../supabase/migrations/20261018125426_prevent_subscription_auth_regression.sql)
- [`supabase/migrations/20261019130000_scheduled_export_entitlement_enforcement.sql`](../../supabase/migrations/20261019130000_scheduled_export_entitlement_enforcement.sql)
- [`supabase/migrations/20261019140000_account_analytics_source_currencies.sql`](../../supabase/migrations/20261019140000_account_analytics_source_currencies.sql)
- [`supabase/migrations/20261019173459_verify_client_export_cleanup.sql`](../../supabase/migrations/20261019173459_verify_client_export_cleanup.sql)
- [`supabase/migrations/20261020100848_security_retention_health.sql`](../../supabase/migrations/20261020100848_security_retention_health.sql)
- [`supabase/migrations/20261020121000_processing_dispatch_current_access.sql`](../../supabase/migrations/20261020121000_processing_dispatch_current_access.sql)
- [`supabase/migrations/20261021143000_allow_workspace_rule_provenance.sql`](../../supabase/migrations/20261021143000_allow_workspace_rule_provenance.sql)

</details>

<details>
<summary>supabase/templates (5)</summary>

- [`supabase/templates/README.md`](../../supabase/templates/README.md)
- [`supabase/templates/confirmation.html`](../../supabase/templates/confirmation.html)
- [`supabase/templates/email-change.html`](../../supabase/templates/email-change.html)
- [`supabase/templates/magic-link.html`](../../supabase/templates/magic-link.html)
- [`supabase/templates/recovery.html`](../../supabase/templates/recovery.html)

</details>

## Public brand assets

<details>
<summary>public (11)</summary>

- [`public/apple-touch-icon.png`](../../public/apple-touch-icon.png)
- [`public/bankverto-app-icon.svg`](../../public/bankverto-app-icon.svg)
- [`public/bankverto-logo-mono.svg`](../../public/bankverto-logo-mono.svg)
- [`public/bankverto-logo-reversed.svg`](../../public/bankverto-logo-reversed.svg)
- [`public/bankverto-logo-stacked.svg`](../../public/bankverto-logo-stacked.svg)
- [`public/bankverto-logo.svg`](../../public/bankverto-logo.svg)
- [`public/bankverto-mark-mono.svg`](../../public/bankverto-mark-mono.svg)
- [`public/bankverto-mark.svg`](../../public/bankverto-mark.svg)
- [`public/icon-192.png`](../../public/icon-192.png)
- [`public/icon-512.png`](../../public/icon-512.png)
- [`public/icon.svg`](../../public/icon.svg)

</details>

## Tests and fixtures

<details>
<summary>Application contracts and regressions (102)</summary>

- [`tests/account-analytics.cjs`](../../tests/account-analytics.cjs)
- [`tests/anonymous-access-boundary.cjs`](../../tests/anonymous-access-boundary.cjs)
- [`tests/assistant-privacy.cjs`](../../tests/assistant-privacy.cjs)
- [`tests/balance-deltas.cjs`](../../tests/balance-deltas.cjs)
- [`tests/billing-webhook-contract.cjs`](../../tests/billing-webhook-contract.cjs)
- [`tests/billing.mjs`](../../tests/billing.mjs)
- [`tests/ca-billing-layout.cjs`](../../tests/ca-billing-layout.cjs)
- [`tests/ca-document-scope.cjs`](../../tests/ca-document-scope.cjs)
- [`tests/ca-role-route-acceptance.cjs`](../../tests/ca-role-route-acceptance.cjs)
- [`tests/ca-uploader-dispatch.cjs`](../../tests/ca-uploader-dispatch.cjs)
- [`tests/category-review-reason.cjs`](../../tests/category-review-reason.cjs)
- [`tests/checkout-verification.cjs`](../../tests/checkout-verification.cjs)
- [`tests/client-delete.cjs`](../../tests/client-delete.cjs)
- [`tests/client-portal.cjs`](../../tests/client-portal.cjs)
- [`tests/commercial-pricing-v2.cjs`](../../tests/commercial-pricing-v2.cjs)
- [`tests/commercial-scope-contract.cjs`](../../tests/commercial-scope-contract.cjs)
- [`tests/confirmation-failures.cjs`](../../tests/confirmation-failures.cjs)
- [`tests/content-nav-cleanup.cjs`](../../tests/content-nav-cleanup.cjs)
- [`tests/db-global-policy-acceptance.mjs`](../../tests/db-global-policy-acceptance.mjs)
- [`tests/db-native-imports.mjs`](../../tests/db-native-imports.mjs)
- [`tests/delete-contract.mjs`](../../tests/delete-contract.mjs)
- [`tests/email-confirmation.cjs`](../../tests/email-confirmation.cjs)
- [`tests/enrichment-progress.mjs`](../../tests/enrichment-progress.mjs)
- [`tests/export-polling.mjs`](../../tests/export-polling.mjs)
- [`tests/exports.mjs`](../../tests/exports.mjs)
- [`tests/extraction-retry-copy.cjs`](../../tests/extraction-retry-copy.cjs)
- [`tests/format-support.cjs`](../../tests/format-support.cjs)
- [`tests/global-currencies.cjs`](../../tests/global-currencies.cjs)
- [`tests/icon-system.cjs`](../../tests/icon-system.cjs)
- [`tests/india-routes.cjs`](../../tests/india-routes.cjs)
- [`tests/india.mjs`](../../tests/india.mjs)
- [`tests/invoice-aging.mjs`](../../tests/invoice-aging.mjs)
- [`tests/ledger-lifecycle.cjs`](../../tests/ledger-lifecycle.cjs)
- [`tests/legal-public-contract.cjs`](../../tests/legal-public-contract.cjs)
- [`tests/live-billing-activation.mjs`](../../tests/live-billing-activation.mjs)
- [`tests/live-billing-readiness.mjs`](../../tests/live-billing-readiness.mjs)
- [`tests/machine-route-allowlist.cjs`](../../tests/machine-route-allowlist.cjs)
- [`tests/mobile-db-audit-contract.mjs`](../../tests/mobile-db-audit-contract.mjs)
- [`tests/mobile-ledger.cjs`](../../tests/mobile-ledger.cjs)
- [`tests/native-statement-uploads.cjs`](../../tests/native-statement-uploads.cjs)
- [`tests/navigation-upload-availability.cjs`](../../tests/navigation-upload-availability.cjs)
- [`tests/overview-review-attention.cjs`](../../tests/overview-review-attention.cjs)
- [`tests/partial-dates.cjs`](../../tests/partial-dates.cjs)
- [`tests/phase3-upload.cjs`](../../tests/phase3-upload.cjs)
- [`tests/plan-capacity-contract.cjs`](../../tests/plan-capacity-contract.cjs)
- [`tests/policies-page.cjs`](../../tests/policies-page.cjs)
- [`tests/policy-revision-contract.cjs`](../../tests/policy-revision-contract.cjs)
- [`tests/pricing-system.cjs`](../../tests/pricing-system.cjs)
- [`tests/processing-dispatch-current-access.mjs`](../../tests/processing-dispatch-current-access.mjs)
- [`tests/processing-dispatch.cjs`](../../tests/processing-dispatch.cjs)
- [`tests/processing-priority.cjs`](../../tests/processing-priority.cjs)
- [`tests/processing-readiness.cjs`](../../tests/processing-readiness.cjs)
- [`tests/processing-source-pdf.mjs`](../../tests/processing-source-pdf.mjs)
- [`tests/processing-status-contract.mjs`](../../tests/processing-status-contract.mjs)
- [`tests/processing-terminal-render.cjs`](../../tests/processing-terminal-render.cjs)
- [`tests/processing-workers-ai.mjs`](../../tests/processing-workers-ai.mjs)
- [`tests/product-cleanup-acceptance.cjs`](../../tests/product-cleanup-acceptance.cjs)
- [`tests/provider-backoff.cjs`](../../tests/provider-backoff.cjs)
- [`tests/provider-lifecycle-evidence.mjs`](../../tests/provider-lifecycle-evidence.mjs)
- [`tests/public-copy-integrity.cjs`](../../tests/public-copy-integrity.cjs)
- [`tests/queue-reliability.cjs`](../../tests/queue-reliability.cjs)
- [`tests/queued-processing-navigation.cjs`](../../tests/queued-processing-navigation.cjs)
- [`tests/quota-retention-contract.mjs`](../../tests/quota-retention-contract.mjs)
- [`tests/qwen-navigation-cutover.cjs`](../../tests/qwen-navigation-cutover.cjs)
- [`tests/razorpay-checkout.mjs`](../../tests/razorpay-checkout.mjs)
- [`tests/razorpay-release-gate.mjs`](../../tests/razorpay-release-gate.mjs)
- [`tests/reconciliation-audit-acceptance.cjs`](../../tests/reconciliation-audit-acceptance.cjs)
- [`tests/report-date-validation.cjs`](../../tests/report-date-validation.cjs)
- [`tests/request-boundaries.cjs`](../../tests/request-boundaries.cjs)
- [`tests/resumable-http.cjs`](../../tests/resumable-http.cjs)
- [`tests/retired-personal-rules-ca-team.cjs`](../../tests/retired-personal-rules-ca-team.cjs)
- [`tests/revamp-v2-ui.cjs`](../../tests/revamp-v2-ui.cjs)
- [`tests/review-planning.mjs`](../../tests/review-planning.mjs)
- [`tests/routing.mjs`](../../tests/routing.mjs)
- [`tests/rule-lifecycle.cjs`](../../tests/rule-lifecycle.cjs)
- [`tests/scheduled-cron-contract.cjs`](../../tests/scheduled-cron-contract.cjs)
- [`tests/scheduled-export-routes.cjs`](../../tests/scheduled-export-routes.cjs)
- [`tests/security-event-retention.cjs`](../../tests/security-event-retention.cjs)
- [`tests/security-policy.cjs`](../../tests/security-policy.cjs)
- [`tests/security-privacy-hardening.cjs`](../../tests/security-privacy-hardening.cjs)
- [`tests/security-retention-health.mjs`](../../tests/security-retention-health.mjs)
- [`tests/seo-footer-contract.cjs`](../../tests/seo-footer-contract.cjs)
- [`tests/session-settings-contract.mjs`](../../tests/session-settings-contract.mjs)
- [`tests/single-admin-routes.cjs`](../../tests/single-admin-routes.cjs)
- [`tests/source-retention.cjs`](../../tests/source-retention.cjs)
- [`tests/statement-auto-recovery.cjs`](../../tests/statement-auto-recovery.cjs)
- [`tests/statement-delete.cjs`](../../tests/statement-delete.cjs)
- [`tests/statement-evidence.cjs`](../../tests/statement-evidence.cjs)
- [`tests/statement-export.mjs`](../../tests/statement-export.mjs)
- [`tests/subscription-recovery.cjs`](../../tests/subscription-recovery.cjs)
- [`tests/support-inbox-status.cjs`](../../tests/support-inbox-status.cjs)
- [`tests/support-request-recovery.cjs`](../../tests/support-request-recovery.cjs)
- [`tests/tally-xml-import-contract.mjs`](../../tests/tally-xml-import-contract.mjs)
- [`tests/transactional-mail.cjs`](../../tests/transactional-mail.cjs)
- [`tests/upload-allowance.cjs`](../../tests/upload-allowance.cjs)
- [`tests/upload-cancellation.cjs`](../../tests/upload-cancellation.cjs)
- [`tests/upload-preparation.mjs`](../../tests/upload-preparation.mjs)
- [`tests/ux-skill-audit.cjs`](../../tests/ux-skill-audit.cjs)
- [`tests/visible-polling.mjs`](../../tests/visible-polling.mjs)
- [`tests/workflow-audit.mjs`](../../tests/workflow-audit.mjs)
- [`tests/workspace-lifecycle.cjs`](../../tests/workspace-lifecycle.cjs)
- [`tests/workspace-upgrades.cjs`](../../tests/workspace-upgrades.cjs)

</details>

<details>
<summary>Browser and responsive QA (6)</summary>

- [`tests/browser-service-timeout.mjs`](../../tests/browser-service-timeout.mjs)
- [`tests/ca-preview-contrast-browser.cjs`](../../tests/ca-preview-contrast-browser.cjs)
- [`tests/device-refinement-browser.cjs`](../../tests/device-refinement-browser.cjs)
- [`tests/pricing-system-browser.cjs`](../../tests/pricing-system-browser.cjs)
- [`tests/responsive-viewport-contract.cjs`](../../tests/responsive-viewport-contract.cjs)
- [`tests/revamp-v2-browser.cjs`](../../tests/revamp-v2-browser.cjs)

</details>

<details>
<summary>tests/db (59)</summary>

- [`tests/db/account-analytics.mjs`](../../tests/db/account-analytics.mjs)
- [`tests/db/account-support.mjs`](../../tests/db/account-support.mjs)
- [`tests/db/api-quota.mjs`](../../tests/db/api-quota.mjs)
- [`tests/db/billing-lifecycle.mjs`](../../tests/db/billing-lifecycle.mjs)
- [`tests/db/ca-workspace-creation.mjs`](../../tests/db/ca-workspace-creation.mjs)
- [`tests/db/claim-enum-regression.mjs`](../../tests/db/claim-enum-regression.mjs)
- [`tests/db/client-delete.mjs`](../../tests/db/client-delete.mjs)
- [`tests/db/client-isolation.mjs`](../../tests/db/client-isolation.mjs)
- [`tests/db/cloudflare-cutover.mjs`](../../tests/db/cloudflare-cutover.mjs)
- [`tests/db/cloudflare-statement-finalization.mjs`](../../tests/db/cloudflare-statement-finalization.mjs)
- [`tests/db/continuations.mjs`](../../tests/db/continuations.mjs)
- [`tests/db/counterparty-labels.mjs`](../../tests/db/counterparty-labels.mjs)
- [`tests/db/export-access.mjs`](../../tests/db/export-access.mjs)
- [`tests/db/extended.mjs`](../../tests/db/extended.mjs)
- [`tests/db/fixtures/authenticated-rpc-review.json`](../../tests/db/fixtures/authenticated-rpc-review.json)
- [`tests/db/fixtures/functions/can_access_ca_client.sql`](../../tests/db/fixtures/functions/can_access_ca_client.sql)
- [`tests/db/fixtures/functions/can_access_ca_document.sql`](../../tests/db/fixtures/functions/can_access_ca_document.sql)
- [`tests/db/fixtures/functions/can_upload.sql`](../../tests/db/fixtures/functions/can_upload.sql)
- [`tests/db/fixtures/functions/current_personal_plan.sql`](../../tests/db/fixtures/functions/current_personal_plan.sql)
- [`tests/db/fixtures/functions/enforce_document_page_quota.sql`](../../tests/db/fixtures/functions/enforce_document_page_quota.sql)
- [`tests/db/fixtures/functions/enforce_document_upload_quota.sql`](../../tests/db/fixtures/functions/enforce_document_upload_quota.sql)
- [`tests/db/fixtures/functions/finalize_document_processing.sql`](../../tests/db/fixtures/functions/finalize_document_processing.sql)
- [`tests/db/fixtures/functions/get_ca_team.sql`](../../tests/db/fixtures/functions/get_ca_team.sql)
- [`tests/db/fixtures/functions/get_effective_personal_entitlements.sql`](../../tests/db/fixtures/functions/get_effective_personal_entitlements.sql)
- [`tests/db/fixtures/functions/get_monthly_personal_usage.sql`](../../tests/db/fixtures/functions/get_monthly_personal_usage.sql)
- [`tests/db/fixtures/functions/has_plan_feature.sql`](../../tests/db/fixtures/functions/has_plan_feature.sql)
- [`tests/db/fixtures/functions/is_admin.sql`](../../tests/db/fixtures/functions/is_admin.sql)
- [`tests/db/fixtures/functions/is_ca_workspace_manager.sql`](../../tests/db/fixtures/functions/is_ca_workspace_manager.sql)
- [`tests/db/fixtures/functions/is_workspace_member.sql`](../../tests/db/fixtures/functions/is_workspace_member.sql)
- [`tests/db/fixtures/functions/record_signup_consent-current.sql`](../../tests/db/fixtures/functions/record_signup_consent-current.sql)
- [`tests/db/fixtures/policies.json`](../../tests/db/fixtures/policies.json)
- [`tests/db/fixtures/rpc-catalog-columns.json`](../../tests/db/fixtures/rpc-catalog-columns.json)
- [`tests/db/fixtures/schema.json`](../../tests/db/fixtures/schema.json)
- [`tests/db/format-diagnostics.mjs`](../../tests/db/format-diagnostics.mjs)
- [`tests/db/format-support.mjs`](../../tests/db/format-support.mjs)
- [`tests/db/graded-review.mjs`](../../tests/db/graded-review.mjs)
- [`tests/db/india-consent.mjs`](../../tests/db/india-consent.mjs)
- [`tests/db/invoice-matching.mjs`](../../tests/db/invoice-matching.mjs)
- [`tests/db/legal-evidence.mjs`](../../tests/db/legal-evidence.mjs)
- [`tests/db/partial-dates.mjs`](../../tests/db/partial-dates.mjs)
- [`tests/db/phase1-financial-precision.mjs`](../../tests/db/phase1-financial-precision.mjs)
- [`tests/db/phase3-cleanup-recovery.mjs`](../../tests/db/phase3-cleanup-recovery.mjs)
- [`tests/db/phase3-retention-notice.mjs`](../../tests/db/phase3-retention-notice.mjs)
- [`tests/db/positive-roles.mjs`](../../tests/db/positive-roles.mjs)
- [`tests/db/provider-backoff.mjs`](../../tests/db/provider-backoff.mjs)
- [`tests/db/quota-reset.mjs`](../../tests/db/quota-reset.mjs)
- [`tests/db/retired-collaboration.mjs`](../../tests/db/retired-collaboration.mjs)
- [`tests/db/review-planning.mjs`](../../tests/db/review-planning.mjs)
- [`tests/db/rpc-isolation.mjs`](../../tests/db/rpc-isolation.mjs)
- [`tests/db/scheduled-exports.mjs`](../../tests/db/scheduled-exports.mjs)
- [`tests/db/security.mjs`](../../tests/db/security.mjs)
- [`tests/db/single-admin.mjs`](../../tests/db/single-admin.mjs)
- [`tests/db/source-cleanup.mjs`](../../tests/db/source-cleanup.mjs)
- [`tests/db/transactional-mail-full-schema.sql`](../../tests/db/transactional-mail-full-schema.sql)
- [`tests/db/transactional-mail.mjs`](../../tests/db/transactional-mail.mjs)
- [`tests/db/upload-allowance.mjs`](../../tests/db/upload-allowance.mjs)
- [`tests/db/uploads.mjs`](../../tests/db/uploads.mjs)
- [`tests/db/workspace-lifecycle.mjs`](../../tests/db/workspace-lifecycle.mjs)
- [`tests/db/workspace-rule-provenance.mjs`](../../tests/db/workspace-rule-provenance.mjs)

</details>

<details>
<summary>Toolchain and source integrity (3)</summary>

- [`tests/local-database-workdir.test.mjs`](../../tests/local-database-workdir.test.mjs)
- [`tests/migration-integrity.test.mjs`](../../tests/migration-integrity.test.mjs)
- [`tests/next-eslint-glob.test.mjs`](../../tests/next-eslint-glob.test.mjs)

</details>

<details>
<summary>tests/sql (1)</summary>

- [`tests/sql/processing-dispatch-current-access.sql`](../../tests/sql/processing-dispatch-current-access.sql)

</details>

## Engineering guides and project records

<details>
<summary>docs (1)</summary>

- [`docs/README.md`](../README.md)

</details>

<details>
<summary>docs/design (1)</summary>

- [`docs/design/design-system.md`](../design/design-system.md)

</details>

<details>
<summary>docs/engineering (2)</summary>

- [`docs/engineering/codebase-maintenance.md`](codebase-maintenance.md)
- [`docs/engineering/file-index.md`](file-index.md)

</details>

<details>
<summary>docs/operations (3)</summary>

- [`docs/operations/cloudflare-setup.md`](../operations/cloudflare-setup.md)
- [`docs/operations/lifecycle-mail-rollout.md`](../operations/lifecycle-mail-rollout.md)
- [`docs/operations/security-incident-log-retention-runbook-2026-10-12.md`](../operations/security-incident-log-retention-runbook-2026-10-12.md)

</details>

<details>
<summary>docs/policy (1)</summary>

- [`docs/policy/ca-data-processing-addendum-draft.md`](../policy/ca-data-processing-addendum-draft.md)

</details>

<details>
<summary>docs/proofs (1)</summary>

- [`docs/proofs/scheduled-export-2026-10-21.jpg`](../proofs/scheduled-export-2026-10-21.jpg)

</details>

<details>
<summary>docs/records/commerce (4)</summary>

- [`docs/records/commerce/PRICING_REDESIGN_PROPOSAL_2026-10-13.md`](../records/commerce/PRICING_REDESIGN_PROPOSAL_2026-10-13.md)
- [`docs/records/commerce/global-currencies-2026-10-22.md`](../records/commerce/global-currencies-2026-10-22.md)
- [`docs/records/commerce/live-billing-activation-2026-10-17.md`](../records/commerce/live-billing-activation-2026-10-17.md)
- [`docs/records/commerce/razorpay-provider-acceptance.md`](../records/commerce/razorpay-provider-acceptance.md)

</details>

<details>
<summary>docs/records/design (11)</summary>

- [`docs/records/design/UI_UX_AUDIT_2026-10-05.md`](../records/design/UI_UX_AUDIT_2026-10-05.md)
- [`docs/records/design/composition-redesign-2026-10-23.md`](../records/design/composition-redesign-2026-10-23.md)
- [`docs/records/design/four-skills-ui-review.md`](../records/design/four-skills-ui-review.md)
- [`docs/records/design/layout-alignment-2026-10-08.md`](../records/design/layout-alignment-2026-10-08.md)
- [`docs/records/design/mobile-readability-review-2026-10-23.md`](../records/design/mobile-readability-review-2026-10-23.md)
- [`docs/records/design/mobile-reliability-verification-2026-10-15.md`](../records/design/mobile-reliability-verification-2026-10-15.md)
- [`docs/records/design/oxfords-review-2026-10-23.md`](../records/design/oxfords-review-2026-10-23.md)
- [`docs/records/design/oxfords-whole-app-review-2026-10-23.md`](../records/design/oxfords-whole-app-review-2026-10-23.md)
- [`docs/records/design/redesign-audit.md`](../records/design/redesign-audit.md)
- [`docs/records/design/redesign-verification.md`](../records/design/redesign-verification.md)
- [`docs/records/design/visual-system-2026-10-08.md`](../records/design/visual-system-2026-10-08.md)

</details>

<details>
<summary>docs/records/features (6)</summary>

- [`docs/records/features/REVIEW_PLANNING_RELEASE.md`](../records/features/REVIEW_PLANNING_RELEASE.md)
- [`docs/records/features/background-processing-2026-10-09.md`](../records/features/background-processing-2026-10-09.md)
- [`docs/records/features/native-export-beta-decision-2026-10-22.md`](../records/features/native-export-beta-decision-2026-10-22.md)
- [`docs/records/features/native-statement-imports-2026-10-23.md`](../records/features/native-statement-imports-2026-10-23.md)
- [`docs/records/features/source-confirmation-release.md`](../records/features/source-confirmation-release.md)
- [`docs/records/features/tally-xml-import-acceptance.md`](../records/features/tally-xml-import-acceptance.md)

</details>

<details>
<summary>docs/records/releases (21)</summary>

- [`docs/records/releases/full-stack-audit-2026-10-15.md`](../records/releases/full-stack-audit-2026-10-15.md)
- [`docs/records/releases/global-operations-records-2026-10-23.md`](../records/releases/global-operations-records-2026-10-23.md)
- [`docs/records/releases/launch-handover-2026-10-20.md`](../records/releases/launch-handover-2026-10-20.md)
- [`docs/records/releases/launch-readiness-2026-10-19.md`](../records/releases/launch-readiness-2026-10-19.md)
- [`docs/records/releases/launch-route-matrix-2026-10-19.md`](../records/releases/launch-route-matrix-2026-10-19.md)
- [`docs/records/releases/launch-route-observations-2026-10-20.json`](../records/releases/launch-route-observations-2026-10-20.json)
- [`docs/records/releases/launch-seo-content-2026-10-19.md`](../records/releases/launch-seo-content-2026-10-19.md)
- [`docs/records/releases/launch-seo-technical-2026-10-19.md`](../records/releases/launch-seo-technical-2026-10-19.md)
- [`docs/records/releases/netlify-vercel-hosting-feasibility-2026-10-11.md`](../records/releases/netlify-vercel-hosting-feasibility-2026-10-11.md)
- [`docs/records/releases/phase12-remaining-acceptance-2026-10-10.md`](../records/releases/phase12-remaining-acceptance-2026-10-10.md)
- [`docs/records/releases/pre-domain-launch-acceptance-2026-10-21.md`](../records/releases/pre-domain-launch-acceptance-2026-10-21.md)
- [`docs/records/releases/production-audit-2026-10-08.md`](../records/releases/production-audit-2026-10-08.md)
- [`docs/records/releases/production-readiness-follow-up-2026-10-04.md`](../records/releases/production-readiness-follow-up-2026-10-04.md)
- [`docs/records/releases/production-readiness-verification-2026-10-12.md`](../records/releases/production-readiness-verification-2026-10-12.md)
- [`docs/records/releases/production-release-2026-10-29.md`](../records/releases/production-release-2026-10-29.md)
- [`docs/records/releases/production-takeover.md`](../records/releases/production-takeover.md)
- [`docs/records/releases/provider-operations-verification-2026-10-19.md`](../records/releases/provider-operations-verification-2026-10-19.md)
- [`docs/records/releases/remaining-release-acceptance-2026-10-28.md`](../records/releases/remaining-release-acceptance-2026-10-28.md)
- [`docs/records/releases/route-control-inventory-2026-10-08.json`](../records/releases/route-control-inventory-2026-10-08.json)
- [`docs/records/releases/verification-2026-10-04.md`](../records/releases/verification-2026-10-04.md)
- [`docs/records/releases/verification-2026-10-09.md`](../records/releases/verification-2026-10-09.md)

</details>

<details>
<summary>docs/records/security-and-policy (12)</summary>

- [`docs/records/security-and-policy/customer-care-policy-review-2026-10-17.md`](../records/security-and-policy/customer-care-policy-review-2026-10-17.md)
- [`docs/records/security-and-policy/database-definer-review-2026-10-19.md`](../records/security-and-policy/database-definer-review-2026-10-19.md)
- [`docs/records/security-and-policy/dependency-advisory-remediation-2026-10-22.md`](../records/security-and-policy/dependency-advisory-remediation-2026-10-22.md)
- [`docs/records/security-and-policy/global-privacy-launch-2026-10-23.md`](../records/security-and-policy/global-privacy-launch-2026-10-23.md)
- [`docs/records/security-and-policy/india-individual-saas-launch-compliance-2026-10-11.md`](../records/security-and-policy/india-individual-saas-launch-compliance-2026-10-11.md)
- [`docs/records/security-and-policy/india-readiness-2026-10-10.md`](../records/security-and-policy/india-readiness-2026-10-10.md)
- [`docs/records/security-and-policy/legal-and-authenticated-acceptance-2026-10-13.md`](../records/security-and-policy/legal-and-authenticated-acceptance-2026-10-13.md)
- [`docs/records/security-and-policy/legal-audit-2026-10-10.md`](../records/security-and-policy/legal-audit-2026-10-10.md)
- [`docs/records/security-and-policy/navigation-content-legal-risk-review-2026-10-11.md`](../records/security-and-policy/navigation-content-legal-risk-review-2026-10-11.md)
- [`docs/records/security-and-policy/security-definer-review-2026-10-28.md`](../records/security-and-policy/security-definer-review-2026-10-28.md)
- [`docs/records/security-and-policy/security-hardening-review-2026-10-20.md`](../records/security-and-policy/security-hardening-review-2026-10-20.md)
- [`docs/records/security-and-policy/security-privacy-operations-2026-10-11.md`](../records/security-and-policy/security-privacy-operations-2026-10-11.md)

</details>

<details>
<summary>docs/ux (2)</summary>

- [`docs/ux/2026-11-06-intentional-section-redesign.md`](../ux/2026-11-06-intentional-section-redesign.md)
- [`docs/ux/2026-11-06-route-motion-audit.md`](../ux/2026-11-06-route-motion-audit.md)

</details>
