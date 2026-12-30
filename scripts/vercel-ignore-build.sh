#!/bin/sh
# Vercel ignores a build on exit 0; exit 1 allows it.
case "$VERCEL_ENV:$VERCEL_GIT_COMMIT_REF" in production:*) exit 1;; *) exit 0;; esac
