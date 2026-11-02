# Graded statement evidence release

Apply `20261102072825_graded_statement_review.sql` before deploying the web and
processing drafts. The migration was applied to production on 2026-11-02. Its filename matches the version assigned by Supabase.
No historical migration is edited or replayed.

Complete source rows finalize normally. Rows missing a date, direction or exact
column-role proof are enriched by the required external Qwen step, then retained
under the document's existing RLS in `statement_metadata.review_pending_rows`.
They are excluded from transaction totals and exports until confirmed.

The new service-only finalizer validates every source position exactly once,
precision, workspace/document ownership, lease and required AI evidence. An older
schema fails visibly at the dedicated RPC instead of dropping pending rows.

The statement page lists pending source rows separately, shows unavailable
checks, and permits current authorized uploaders/managers to confirm only missing
facts against the original. The database rechecks scope, locks and available
arithmetic. Completion inserts one transaction, preserves existing transaction
IDs and money/text, removes that pending row, and writes an audit record.
Sign-off is guarded in the database while any pending row remains.

Pending originals are downloadable for seven days; cleanup retries and retention
holds still apply. Completion makes source cleanup due immediately. Expired
originals are unavailable even if object deletion is retrying. Extracted private
review rows remain available for confirmation against the user's own copy.

Experimental column inference remains **off by default**. Processing operators
can set `BANKVERTO_LAYOUT_INFERENCE=1` after reviewing the repeatable synthetic
comparison in the processing PR. Do not enable it as part of this schema release.
Checkpoints are invalidated when the inference setting changes.

Validation: `npm run test:statement-evidence`, `npm run test:db`,
`npm run test:migrations`, `npm run typecheck`, `npm run prebuild` and the production
build. PGlite executes the actual old and new SQL functions in isolated schemas;
these checks do not modify the hosted database.
