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

const exact = existsSync(output);
const count = exact
  ? countBundles(output)
  : Object.keys(JSON.parse(readFileSync('vercel.json', 'utf8')).functions ?? {}).length + SHARED_BUNDLES;
console.log(`${exact ? 'Counted' : 'Estimated'} ${count} of ${LIMIT} Vercel functions.`);
if (count > LIMIT) {
  console.error('Too many Serverless Functions for the Vercel Hobby plan. Consolidate vercel.json `functions` entries.');
  process.exit(1);
}
