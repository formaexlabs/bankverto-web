# Frozen migration history — do not deploy

The canonical production Supabase CLI workdir is **database/**, with forward migrations in `database/supabase/migrations/`.

This directory is the immutable historical regression-fixture source. Its legacy timestamps do not match the recovered production migration history. Do not run a database push from this directory; do not edit or delete historical SQL. See [database/README.md](../database/README.md) for the verified reconstruction and deployment procedure.
