#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CSV = path.resolve(__dirname, '..', '..', 'merchant-registry-build', 'out', 'public_merchant_registry_250k.csv');
const DEFAULT_BATCH_SIZE = 25_000;
const UPSERT_CHUNK_SIZE = 1_000;
const REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_DEACTIVATED_SOURCE_ALIASES = new Map([
  ['pointspick_mcc:usps', true],
]);

function parseArgs(argv) {
  let apply = false;
  let csvPath = DEFAULT_CSV;
  let batchSize = DEFAULT_BATCH_SIZE;
  const exclude = new Set();
  const deactivate = new Set();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--apply') apply = true;
    else if (arg === '--dry-run') apply = false;
    else if (arg === '--file' && argv[i + 1]) {
      csvPath = path.resolve(argv[++i]);
    } else if (arg.startsWith('--file=')) {
      csvPath = path.resolve(arg.slice('--file='.length));
    } else if (arg.startsWith('--csv=')) {
      csvPath = path.resolve(arg.slice('--csv='.length));
    } else if (arg.startsWith('--batch-size=')) {
      const n = Number(arg.slice('--batch-size='.length));
      if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid --batch-size: ${arg}`);
      batchSize = n;
    } else if (arg.startsWith('--exclude=')) {
      for (const item of arg.slice('--exclude='.length).split(',')) {
        const cleaned = item.trim().toLowerCase();
        if (cleaned) exclude.add(cleaned);
      }
    } else if (arg.startsWith('--deactivate=')) {
      for (const item of arg.slice('--deactivate='.length).split(',')) {
        const cleaned = item.trim().toLowerCase();
        if (cleaned) deactivate.add(cleaned);
      }
    }
  }
  return {apply, csvPath, batchSize, exclude, deactivate};
}

function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function loadCsvRows(csvPath, excludeSet, deactivateSet = new Set()) {
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Registry CSV not found: ${csvPath}`);
  }
  const raw = fs.readFileSync(csvPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length < 2) throw new Error('CSV appears empty.');
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const required = [
    'alias_norm', 'display_name', 'match_mode', 'direction', 'country_code',
    'region', 'personal_category', 'ca_category', 'mcc_code', 'source',
    'license', 'confidence', 'location_count', 'raw_category',
  ];
  for (const col of required) {
    if (!headers.includes(col)) throw new Error(`Missing required CSV column: ${col}`);
  }
  const idx = Object.fromEntries(headers.map((h, i) => [h, i]));
  const rows = [];
  let excludedCount = 0;
  let deactivatedCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i]);
    if (vals.length < headers.length) continue;
    const aliasNorm = String(vals[idx.alias_norm] ?? '').trim().toLowerCase();
    if (!aliasNorm) continue;
    if (excludeSet.has(aliasNorm)) {
      excludedCount++;
      continue;
    }
    const source = String(vals[idx.source] ?? '').trim();
    const direction = String(vals[idx.direction] ?? 'both').trim();
    const isDeactivated =
      deactivateSet.has(aliasNorm) ||
      DEFAULT_DEACTIVATED_SOURCE_ALIASES.has(`${source}:${aliasNorm}`) ||
      ((aliasNorm === 'cdsl' || aliasNorm === 'nsdl') && direction !== 'dr');
    if (isDeactivated) deactivatedCount++;
    rows.push({
      alias_norm: aliasNorm,
      display_name: String(vals[idx.display_name] ?? '').trim(),
      match_mode: String(vals[idx.match_mode] ?? 'exact').trim(),
      direction,
      country_code: String(vals[idx.country_code] ?? 'GLOBAL').trim().toUpperCase(),
      region: String(vals[idx.region] ?? 'GLOBAL').trim().toUpperCase(),
      personal_category: String(vals[idx.personal_category] ?? '').trim(),
      ca_category: String(vals[idx.ca_category] ?? '').trim(),
      mcc_code: String(vals[idx.mcc_code] ?? '').trim() || null,
      source,
      license: String(vals[idx.license] ?? '').trim(),
      confidence: Number(vals[idx.confidence] ?? 0),
      location_count: Number.parseInt(String(vals[idx.location_count] ?? '1'), 10) || 1,
      raw_category: String(vals[idx.raw_category] ?? '').trim() || null,
      is_active: !isDeactivated,
    });
  }
  return {rows, excludedCount, deactivatedCount};
}

async function applyBatches(rows, batchSize) {
  const {createClient} = await import('@supabase/supabase-js');
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for --apply.');
  }
  const db = createClient(url, serviceKey, {
    auth: {persistSession: false, autoRefreshToken: false},
    global: {
      fetch: (input, init = {}) => fetch(input, {...init, signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS)}),
    },
  });
  const totalBatches = Math.ceil(rows.length / batchSize);
  let loaded = 0;

  for (let b = 0; b < totalBatches; b++) {
    const start = b * batchSize;
    const batch = rows.slice(start, start + batchSize);
    for (let i = 0; i < batch.length; i += UPSERT_CHUNK_SIZE) {
      const chunk = batch.slice(i, i + UPSERT_CHUNK_SIZE);
      const {error} = await db
        .from('public_merchant_registry')
        .upsert(chunk, {onConflict: 'alias_norm,match_mode,direction,country_code'});
      if (error) throw new Error(`Upsert failed in batch ${b + 1} chunk ${i}: ${error.message}`);
    }
    loaded += batch.length;
    console.log(`Batch ${b + 1}/${totalBatches}: upserted ${batch.length.toLocaleString()} rows (total ${loaded.toLocaleString()})`);
  }

  const {count, error: countErr} = await db
    .from('public_merchant_registry')
    .select('*', {count: 'exact', head: true});
  if (countErr) console.warn(`WARN: count verification failed: ${countErr.message}`);
  else console.log(`Verified public_merchant_registry row count: ${(count ?? 0).toLocaleString()}`);
  console.log('Reminder: run `ANALYZE public.public_merchant_registry;` and check `pg_total_relation_size`.');
}

async function main() {
  const {apply, csvPath, batchSize, exclude, deactivate} = parseArgs(process.argv.slice(2));
  const {rows, excludedCount, deactivatedCount} = loadCsvRows(csvPath, exclude, deactivate);
  const totalBatches = Math.ceil(rows.length / batchSize);
  const lastBatchSize = rows.length % batchSize || (rows.length > 0 ? batchSize : 0);

  console.log(`Mode          : ${apply ? 'APPLY' : 'DRY-RUN'}`);
  console.log(`CSV path      : ${path.basename(csvPath)}`);
  console.log(`Parsed rows   : ${rows.length.toLocaleString()}${excludedCount ? ` (excluded ${excludedCount})` : ''}${deactivatedCount ? ` (deactivated ${deactivatedCount})` : ''}`);
  console.log(`Batch size    : ${batchSize.toLocaleString()} (HTTP chunk: ${UPSERT_CHUNK_SIZE.toLocaleString()}, timeout: ${REQUEST_TIMEOUT_MS / 1000}s)`);
  console.log(`Batch count   : ${totalBatches} (last batch: ${lastBatchSize.toLocaleString()} rows)`);

  if (!apply) {
    console.log('Dry-run complete. No database writes performed.');
    return;
  }
  await applyBatches(rows, batchSize);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
