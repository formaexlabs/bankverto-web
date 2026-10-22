# Next.js ESLint directory glob adapter

The pinned Next 16.4.1 ESLint plugin uses fast-glob only in
`dist/utils/get-root-dirs.js`, calling `globSync(pattern, {onlyDirectories: true})`.
Its dependency chain installed braces 3.0.3, affected by
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).
There is no patched braces release as of 2026-10-22.

The root package override replaces fast-glob with this private directory-only
adapter. It delegates matching to pinned tinyglobby 0.2.17, which uses fdir and
picomatch without braces or micromatch. It disables directory expansion,
preserves absolute paths, strips trailing directory separators, and makes
trailing globstars select descendants. Patterns over 4096 characters are
rejected before parsing. No Next.js lint rules are removed or downgraded.

This does **not** implement the complete fast-glob API. The dependency regression
asserts that Next 16.4.1 is its sole consumer, checks its compiled imports, tests
actual Next root resolution, and verifies a real core-web-vitals warning. It
also rejects unexpected options/API use. The checks run during prebuild so a
new consumer or Next version requires review before deployment.

Supported scopes include literal roots, arrays, ordinary wildcard roots, brace
alternatives, and recursive roots. A trailing globstar whose prefix combines
brace alternatives with wildcards is rejected for explicit review; Bankverto
does not configure such a root. This avoids silently changing lint scope for
complex future monorepo settings.

Run `npm ci`, `npm run test:lint-toolchain`, `npm run lint`, and `npm audit`.
The local package is an explicit development dependency so clean npm installs
also resolve its pinned matcher dependency. It is never published to npm.

Remove this override, local package, and its regression gate when the Next.js
ESLint toolchain no longer requires the vulnerable dependency. Do not silence
the advisory or force an incompatible ESLint-config downgrade.
