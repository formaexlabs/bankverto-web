// Vercel Hobby rejects a deployment with more than 12 Serverless Functions.
// With a build output present the bundles are counted exactly. Otherwise this is a
// conservative estimate: Vercel splits a route into its own bundle when it has its
// own vercel.json `functions` entry, plus the shared bundles Next.js always emits.
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';

const LIMIT = 12;
const SHARED_BUNDLES = 3; // app routes, API routes, proxy
const output = '.vercel/output/functions';

function countBundles(dir) {
  return readdirSync(dir, {withFileTypes: true}).reduce((total, entry) => {
    // Routes that share a bundle are symlinks to it and are not counted again.
    if (!entry.isDirectory()) return total;
    return total + (entry.name.endsWith('.func') ? 1 : countBundles(path.join(dir, entry.name)));
  }, 0);
}

// Without a Vercel build output, estimate from route configuration: Vercel gives each distinct
// exported `maxDuration` (and each vercel.json functions entry) its own bundle, on top of the
// default app/api bundles and the proxy. This is what broke deploys after /api/upload/status
// introduced a unique maxDuration of 10.
function routeFiles(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(e => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? routeFiles(full) : e.name === 'route.ts' ? [full] : [];
  });
}
function estimate() {
  const configured = new Set(Object.keys(JSON.parse(readFileSync('vercel.json', 'utf8')).functions ?? {}).map(f => path.normalize(f)));
  const durations = new Set();
  for (const file of routeFiles('app/api')) {
    if (configured.has(path.normalize(file))) continue;
    const m = readFileSync(file, 'utf8').match(/export const maxDuration\s*=\s*(\d+)/);
    if (m) durations.add(m[1]);
  }
  return configured.size + durations.size + SHARED_BUNDLES;
}
const exact = existsSync(output);
const count = exact
  ? countBundles(output)
  : estimate();
console.log(`${exact ? 'Counted' : 'Estimated'} ${count} of ${LIMIT} Vercel functions.`);
if (count > LIMIT) {
  console.error('Too many Serverless Functions for the Vercel Hobby plan. Consolidate vercel.json `functions` entries.');
  process.exit(1);
}
