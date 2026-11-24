import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  // Request-start and browser-hydration state updates are intentional in the
  // current client loaders. Keep this compiler performance advice visible;
  // hook ordering, dependencies, purity and Next.js correctness stay enforced.
  { files: ['**/*.{js,jsx,mjs,ts,tsx}'], rules: { 'react-hooks/set-state-in-effect': 'warn' } },
  // Declaration-only .d.mts files are parsed by TypeScript, not as executable JS.
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', '**/*.d.mts']),
]);
