# Authenticated SECURITY DEFINER review — 28 October 2026

All 58 currently flagged functions are intentionally user-facing RPCs or RLS/storage predicates. Their names alone do not make them worker-only. Revoking every authenticated grant would break uploads, exports, review, deletion and quota checks. The separate 61 service-only/trigger functions retain their existing restrictions; the new provider-backoff RPC is service-only.

This catalog review records observed guards. The local database suite now exercises a foreign-object denial or current-actor scope case for every classified RPC, using the reviewed production function definitions and synthetic resources. Existing workflow tests retain positive-role coverage. The harness supplements older schema metadata and is not a substitute for complete PostgreSQL replay or proof against every argument combination.

| Function | Classification | Observed authorization |
| --- | --- | --- |
| `accept_current_legal_terms(text,text,boolean)` | User-facing | current actor |
| `assign_ca_document_client(uuid,uuid)` | User-facing | current actor, CA manager |
| `can_access_ca_client(uuid)` | User-facing | current actor, CA manager, client/document membership, designated platform owner |
| `can_access_ca_document(uuid)` | User-facing | current actor, CA manager, client/document membership, designated platform owner |
| `can_download_transaction_export(text)` | User-facing | current actor |
| `can_manage_financial_workspace(uuid)` | User-facing | current actor, financial workspace owner/manager, CA manager |
| `can_remove_client_export(text)` | User-facing | current actor, CA manager |
| `can_remove_workspace_export(text)` | User-facing | current actor |
| `can_upload()` | User-facing | current actor, designated platform owner |
| `confirm_ca_invoice_match(uuid,uuid)` | User-facing | current actor, CA manager |
| `consume_api_quota(text)` | User-facing | current actor |
| `create_ca_invoice(uuid,uuid,text,text,date,date,numeric,text,text)` | User-facing | current actor, CA manager |
| `create_ca_workspace(text)` | User-facing | current actor |
| `create_personal_financial_account(text,text,text,text,text)` | User-facing | current actor, designated platform owner |
| `current_personal_plan(uuid)` | User-facing | current actor |
| `delete_ca_invoice(uuid)` | User-facing | current actor, CA manager |
| `delete_personal_financial_account(uuid)` | User-facing | current actor |
| `disable_export_schedule(uuid)` | User-facing | current actor, CA manager |
| `enforce_ca_workspace_limits(uuid,boolean,boolean)` | User-facing | CA manager |
| `ensure_personal_workspace()` | User-facing | current actor |
| `fail_transaction_export_dispatch(uuid)` | User-facing | current actor |
| `finish_ca_client_deletion(uuid,uuid,uuid[])` | User-facing | current actor, CA manager |
| `finish_ca_workspace_deletion(uuid,uuid[])` | User-facing | current actor |
| `get_ca_workspace_usage(uuid)` | User-facing | CA manager |
| `get_effective_personal_entitlements(uuid)` | User-facing | current actor |
| `get_monthly_personal_usage(uuid)` | User-facing | current actor |
| `get_personal_budget_summary(date)` | User-facing | current actor |
| `get_personal_recurring_insights(date,date)` | User-facing | current actor |
| `get_platform_security_summary()` | User-facing | current actor, designated platform owner |
| `get_user_ca_workspaces()` | User-facing | current actor |
| `has_plan_feature(uuid,uuid,text)` | User-facing | current actor, designated platform owner |
| `is_admin()` | User-facing | current actor, designated platform owner |
| `is_ca_workspace_manager(uuid)` | User-facing | current actor, CA manager, designated platform owner |
| `is_workspace_member(uuid)` | User-facing | current actor |
| `personal_analytics(date,date,text)` | User-facing | current actor |
| `personal_budget_planning(date)` | User-facing | current actor |
| `personal_financial_account_analytics(uuid)` | User-facing | current actor |
| `post_support_ticket_message(uuid,text)` | User-facing | current actor, designated platform owner |
| `prepare_ca_client_deletion(uuid,uuid)` | User-facing | current actor, CA manager |
| `prepare_ca_workspace_deletion(uuid,text)` | User-facing | current actor |
| `prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid)` | User-facing | current actor |
| `prepare_processing_dispatch(uuid)` | User-facing | current actor, CA manager, client/document membership, designated platform owner |
| `prepare_transaction_export(uuid,text,date,date,uuid)` | User-facing | current actor, CA manager, designated platform owner |
| `remove_ca_invoice_match(uuid)` | User-facing | current actor, CA manager |
| `remove_transaction_link(uuid)` | User-facing | current actor, financial workspace owner/manager |
| `rename_ca_workspace(uuid,text)` | User-facing | current actor |
| `save_export_schedule(uuid,text,text,uuid)` | User-facing | current actor, CA manager |
| `set_document_deletion_intent(uuid,boolean)` | User-facing | financial workspace owner/manager |
| `set_document_financial_account(uuid,uuid)` | User-facing | current actor |
| `set_document_review_scope(uuid,text,date,date)` | User-facing | current actor, financial workspace owner/manager |
| `set_document_review_signoff(uuid,boolean,text)` | User-facing | current actor, financial workspace owner/manager |
| `set_review_period(uuid,uuid,uuid,date,date,boolean,text)` | User-facing | current actor, financial workspace owner/manager |
| `set_support_ticket_status(uuid,text)` | User-facing | current actor, designated platform owner |
| `set_transaction_allocations(uuid,jsonb)` | User-facing | current actor, financial workspace owner/manager |
| `set_transaction_link(uuid,uuid,text)` | User-facing | current actor, financial workspace owner/manager |
| `suggest_ca_invoice_matches(uuid)` | User-facing | current actor, CA manager |
| `update_personal_financial_account(uuid,text,text,text,text,text,boolean)` | User-facing | current actor, designated platform owner |
| `update_transaction_review(uuid,jsonb)` | User-facing | current actor, CA manager, designated platform owner |

The three `p_user_id` read RPCs require `p_user_id=auth.uid()`; `has_plan_feature` additionally requires membership. Deletion finishers validate workspace manager/owner and actual storage absence rather than trusting client receipts. Dispatch preparation validates current document ownership, scoped uploader or CA manager before releasing a one-use token. Designated-owner predicates are not generic profile-admin checks.

No grants are relaxed by this review. No production financial records were accessed for it.


The later format-support migration adds three explicitly guarded authenticated RPCs
and two service-only cleanup RPCs, covered by `tests/db/format-support.mjs`. They are
proposed changes, separate from this 58-function production snapshot. The complete
local suite now includes 592 original/catalog checks plus the support-specific suite.


29 October proposed date-completion RPC: `complete_partial_date(uuid,integer,text,text)`
is intentionally authenticated with current document authority, a partial/idle job
requirement, review locks, missing-position allowlist and immutable actor/date/reason
audit. Browser roles cannot write its underlying tables. The draft-save RPC is
service-only and requires the active unexpired worker lease. The deferred completion
trigger is not client-callable. Separate PGlite tests reject cross-user access,
revoked authority, financial-field mutation, locked reviews and premature completion.
The fixed 58-function catalog above describes production before these unapplied
forward migrations, rather than claiming the proposed additions are already live.
