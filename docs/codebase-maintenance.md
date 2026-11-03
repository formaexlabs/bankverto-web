# Current source ownership and cleanup

The source tree retains active Next routes, shared components, styles, current
tests, licensed Neue Corp assets, legal/operational records and immutable database
migrations. Filesystem routes and dynamic assets must not be classified as unused
merely because they have no JavaScript import.

The November 2026 cleanup removes the unreferenced `lib/tax-regions.ts` prototype,
the superseded October mobile-ledger capture bundle, its one-off scripts/fixture,
and the former Jakarta/Instrument font files and their associated licenses. The
capture harness depended on an undeclared Playwright installation and an obsolete
font. Its 29 generated report/screenshot files describe the previous typography.
Current mobile-ledger, workflow, amount, permission and rendered-processing tests
remain in the normal checks. Historical captures remain recoverable in Git.

Neue Corp WOFF2 and OTF files are both active dependencies: the app layout uses
WOFF2 while `app/opengraph-image.tsx` reads OTF. Brand assets are preserved.
`DESIGN.md` now reflects the current owner-authorized font rather than the older
instruction forbidding it.

New database work belongs to `database/supabase/migrations`; frozen history is
not a duplicate deployment path to delete or replay. Deployment uses the existing
Vercel project and production environment. No billing, entitlement or financial
record changes are part of this cleanup.
