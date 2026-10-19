# Privileged database routine review — 19 October 2026

Reviewed the bodies and grants of all 58 production `public` SECURITY DEFINER routines executable by `authenticated`. This is a source-level authorization review, supported by the existing database regression suite; it is not an independent penetration test or proof of every possible concurrent interleaving.

Production metadata checks: anonymous EXECUTE on public definer routines = 0; authenticated/anonymous CREATE on public schema = false. The functions set search_path. Public-schema paths therefore do not give ordinary users schema creation privileges. Functions with an empty path use qualified application relations. No blanket privilege revocation was applied.

## Fixed finding

`finish_ca_client_deletion` previously trusted the caller's removed-export IDs. A direct caller could erase export metadata before removing its private object, losing the recovery reference. Migration `20261019173459_verify_client_export_cleanup.sql` verifies object absence in the same function before consuming those receipts. It preserves client/workspace scope, reserved deletion, active-export protection, shared documents, bounded batches and audit records. Its search_path is empty. The whole-practice deletion flow already had an equivalent check.

The isolated database test rejects a forged receipt while retaining both the export record and object metadata, then exercises the authorized removal/continuation flow. Full deletion regression and 471 database checks pass. The migration was applied to test and production; production inspection confirms the guard, authenticated execution and anonymous denial. Storage file deletion remains the Storage API's job; this migration never deletes storage metadata.

## Reviewed surface

| Routine | Authorization and boundary inspected |
| --- | --- |
| `accept_current_legal_terms` | Caller-only acceptance; supported policy versions and explicit adult confirmation. |
| `assign_ca_document_client` | CA manager or original client uploader; active client must share document workspace. |
| `can_access_ca_client` | Boolean predicate; manager/platform operator or currently assigned client. |
| `can_access_ca_document` | Boolean predicate; workspace and client-document association. |
| `can_download_transaction_export` | Requester, active workspace membership, completed status and expiry. |
| `can_manage_financial_workspace` | Personal owner or CA manager. |
| `can_remove_client_export` | Reserved client deletion, scoped export path and manager. |
| `can_remove_workspace_export` | Reserved practice deletion, actual owner and scoped export path. |
| `can_upload` | Caller quota; intentional platform-admin unlimited override. |
| `confirm_ca_invoice_match` | Manager, same client/workspace/currency/amount/direction, bounded dates and uniqueness. |
| `consume_api_quota` | Caller-only allowlisted buckets; atomic counter update. |
| `create_ca_invoice` | Manager, bounded validated details, active scoped client and workspace serialization. |
| `create_ca_workspace` | Caller becomes owner; bounded name. |
| `create_personal_financial_account` | Own personal workspace, input validation and serialized account quota. |
| `current_personal_plan` | Requested user must equal caller. |
| `delete_ca_invoice` | Manager; matched invoice cannot be deleted first. |
| `delete_personal_financial_account` | Own account only; preserve statements and audit unassignment. |
| `disable_export_schedule` | Actual personal owner or CA manager; clears pending schedule reference. |
| `enforce_ca_workspace_limits` | Manager-only helper with workspace advisory lock. |
| `ensure_personal_workspace` | Caller-only workspace/member creation; conflict-safe. |
| `fail_transaction_export_dispatch` | Requester-only queued, unclaimed, zero-attempt export. |
| `finish_ca_client_deletion` | Manager and reserved client; new physical export absence check before receipt consumption. |
| `finish_ca_workspace_deletion` | Actual owner, reserved practice, physical export absence and remaining-record checks. |
| `get_ca_workspace_usage` | CA manager; scoped plan, usage and billing. |
| `get_effective_personal_entitlements` | Requested user must equal caller. |
| `get_monthly_personal_usage` | Caller-owned personal workspace and immutable usage ledger. |
| `get_personal_budget_summary` | Derives caller's personal workspace; currency-specific totals. |
| `get_personal_recurring_insights` | Derives caller's workspace; bounded date range and currency grouping. |
| `get_platform_security_summary` | Sole platform owner; aggregate metadata only. |
| `get_user_ca_workspaces` | Current caller's memberships; excludes deleted practices. |
| `has_plan_feature` | Caller identity, current membership, inherited feature list; intentional Admin override. |
| `is_admin` | Internal sole-owner registry plus profile role; not editable user metadata. |
| `is_ca_workspace_manager` | Live CA workspace; owner/current qualified manager or platform operator. |
| `is_workspace_member` | Live workspace; own workspace or current plan-qualified seat. |
| `personal_analytics` | Caller-owned workspace, analytics entitlement and separate currencies. |
| `personal_budget_planning` | Caller-owned workspace, bounded month and exact spending events. |
| `personal_financial_account_analytics` | Caller-owned account; source currencies, exact amounts and bounded recent/month groups. |
| `post_support_ticket_message` | Ticket owner or sole operator; bounded body and server-derived author role. |
| `prepare_ca_client_deletion` | Manager, client/workspace match, review/export locks and bounded manifest. |
| `prepare_ca_workspace_deletion` | Actual owner, exact confirmation, billing/job/review guards and bounded manifest. |
| `prepare_consented_statement_upload` | Caller, versioned notice, underlying upload authorization and ownership check. |
| `prepare_processing_dispatch` | Authenticated owner/manager/original CA uploader or operator; scoped expiring token. |
| `prepare_transaction_export` | Caller quota and feature; personal owner or scoped CA manager/client; bounded immutable snapshot. |
| `remove_ca_invoice_match` | Manager, scoped invoice and audit trail. |
| `remove_transaction_link` | Financial-workspace manager and unlocked source documents. |
| `rename_ca_workspace` | Actual owner; bounded name and deletion-state guard. |
| `save_export_schedule` | Actual owner/manager, live workspace, active client, current scheduling/format entitlement. |
| `set_document_deletion_intent` | Financial-workspace manager, advisory lock and review guard. |
| `set_document_financial_account` | Personal owner; target account must be active in same workspace. |
| `set_document_review_scope` | Financial-workspace manager, unlocked document and bounded scope. |
| `set_document_review_signoff` | Manager, shared lock, completed/reviewed transactions; reopening requires reason. |
| `set_review_period` | Manager, client/account workspace scope, bounded dates and advisory lock. |
| `set_support_ticket_status` | Ticket owner or operator; customers limited to reopen/close. |
| `set_transaction_allocations` | Manager, unlocked source, exact split total and ledger-mapping entitlement. |
| `set_transaction_link` | Manager, exact currency/direction/value/date checks and client/account boundaries. |
| `suggest_ca_invoice_matches` | Manager, scoped invoice/client, same currency/amount/direction and bounded candidates. |
| `update_personal_financial_account` | Own account; validated fields and serialized reactivation capacity. |
| `update_transaction_review` | Authenticated owner/CA manager/operator; patch allowlist, scoped category, canonical money excluded. |

## Operator trust and limits

Platform Admin intentionally has broad access in existing helpers and RLS, including some tenant financial records. This review did not remove that product role or certify that an ordinary Admin session is least-privilege support access. The sole-owner registry is distinct from editable profile metadata, and an ordinary user cannot gain the role through the reviewed client APIs. Operator session/MFA, backup restoration, complete infrastructure logging and all paid role/device flows still require separate acceptance.

Underlying service-only functions, triggers and policies are dependencies; the review here is specifically the 58 authenticated entry points. A configured search_path and an advisory warning count alone are not a security finding or certification.
