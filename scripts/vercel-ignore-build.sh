#!/bin/sh
# Vercel ignores a build on exit 0; exit 1 allows it.
case "$VERCEL_ENV:$BANKVERTO_DESIGN_PREVIEW:$VERCEL_GIT_COMMIT_REF" in production:*|preview:*:feature/ca-workspace-responsive-refresh|preview:1:design/visible-notion-rebuild-2026-11-24|preview:1:design/authenticated-workbench-v3-2026-11-24|preview:*:fix/cloudflare-vision-timeout-recovery|preview:*:fix/gemma-authoritative-extraction|preview:*:fix/semantic-transaction-enrichment|preview:*:fix/enrichment-coverage-and-titles|preview:*:fix/review-state-provenance|preview:*:fix/unified-semantic-classifier) exit 1;; *) exit 0;; esac
