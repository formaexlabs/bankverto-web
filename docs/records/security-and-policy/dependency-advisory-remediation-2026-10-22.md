# Development dependency advisory remediation — 2026-10-22

Resolved the braces advisory by removing the affected implementation from the
installed development dependency tree. No advisory is suppressed and Next.js
ESLint rules are retained at their existing version.

## Cause and change

`eslint-config-next@16.4.1` brought in
`@next/eslint-plugin-next -> fast-glob@3.3.1 -> micromatch@4.0.8 -> braces@3.0.3`.
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
has no upstream patched braces release as of this audit date. The latest Next
ESLint package checked also retained this chain.

The Next plugin uses only `globSync(pattern, {onlyDirectories: true})` in its
root-directory helper. The private adapter in `tools/next-eslint-glob` supplies
that operation using tinyglobby 0.2.17. Its fdir/picomatch implementation does
not depend on braces or micromatch. No unrelated registry versions were changed.

A root npm override and explicit local development dependency make the package
resolve consistently with npm 10 and 11. The lockfile names the replacement as
`@bankverto/next-eslint-glob`; a `fast-glob` alias in npm's tree is this authored
adapter, not the original registry implementation. Clean installs remove the
vulnerable implementation and its unused dependencies.

## Compatibility and verification

- Clean installs passed with npm 10.9.4, npm 11.9.0 and npm 11.19.1.
- Full `npm audit --json`, including development dependencies: zero reported
  vulnerabilities. `npm ls` reports no invalid dependency edges.
- Four regression tests pass: sole consumer/API/version guard, actual Next
  directory resolution, bounded rejection of deeply nested brace input, and
  a real Next core-web-vitals warning to prove lint rules stay enabled.
- Eleven directory pattern scopes were compared with the original fast-glob
  implementation in a disposable sandbox, including literal, absolute,
  wildcard, brace, recursive, exclusion and missing-directory cases.
- ESLint and TypeScript checks pass; the production build passes with synthetic
  public Supabase settings. Existing lint warnings remain warnings.

The adapter intentionally supports the pinned Next root helper rather than
the full fast-glob API. Patterns over 4096 characters, unexpected options,
and recursive prefixes combining braces with wildcards are rejected for
explicit review. Bankverto does not configure those complex roots. Prebuild
regressions reject another dependency consumer or a changed Next plugin.

Remove this temporary override when the upstream Next ESLint dependency tree
no longer requires the vulnerable implementation. The adapter's
[README](../../../tools/next-eslint-glob/README.md) records the maintenance contract.
No database, backend, billing/minutes or authentication-plan settings changed.
