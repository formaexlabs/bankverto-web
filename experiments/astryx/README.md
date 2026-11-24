# Isolated Astryx pilot (not a production dependency)

This separate Git branch contains a small, standalone Next.js/React 19 application using the actual Astryx Button and built neutral theme. It uses synthetic financial records and local React state only, with no account, API, database or payment code. Do not deploy it or merge this experiment into the redesign branch. The root package and lockfile are unchanged.

## Run on an existing local machine
From a checkout of this experimental branch: `cd experiments/astryx`, `npm install --package-lock-only`, review generated lockfile and `npm audit`, then `npm ci`, `npm run build`, `npm run dev`. Use localhost:3000. No cloud project or paid resource is needed. Exact top-level package versions are pinned; the transitive lockfile is not generated yet because the current execution environment cannot resolve registry.npmjs.org. No dependency installation, runtime, CSP, performance, or visual compatibility claim is made.

## Acceptance
Test 320, 375, 768, 1024 and 1440px. Keyboard Tab and activation, selected/disabled feedback, focus contrast, status announcement, exact currency amount, reset, reduced motion, style leakage and no external requests. Verify production nonce CSP with a locally served nonce test before any adoption. Compare bundle output and licensing. No global reset, external fonts or runtime styling plugin in the pilot. Keep the actual Bankverto font and design tokens if adopted; system font here is a deliberate isolated fixture. Astryx remains beta; select only components with clear measurable value. References: https://github.com/meta/astryx and https://github.com/meta/astryx/wiki/Distribution.
