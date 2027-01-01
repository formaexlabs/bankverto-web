const SOURCE_PRIORITY = {
  curated_core: 1,
  curated_descriptor: 2,
  curated_utility_in: 2,
  curated_nbfc_in: 2,
  curated_saas_global: 2,
  nse_equity: 3,
  nse_sme: 3,
  amfi_mf: 3,
  pointspick_mcc: 4,
  overture_in: 5,
  overture_global_brands: 6,
};

const TIER1_BYPASS_RE = /\b(?:UPI\/REV|UPI\/REF|BLKIFT|FIN[_\s-]*IFT)\b|(?:^|[\/\s-])IFT(?:[\/\s-]|$)/i;
const AGGREGATOR_ONLY_TOKENS = new Set([
  'vyapar',
  'paytmqr',
  'bharatp',
  'bharatpe',
  'mswipe',
  'pinelab',
  'pinelabs',
  'atomtechno',
  'razorpay',
  'cashfree',
  'easebuzz',
  'ibkpos',
  'billdesk',
  'indiaideas',
  'ccavenue',
  'payu',
  'decfin',
  'pipopay',
  'juspay',
]);

const DIVIDEND_CUE_RE = /\b(?:DIV|IDV|FIN\s*DIV|INT\s*DIV|INTERIM|FINAL\s*DIV)\b/i;
const MF_CUE_RE = /\b(?:MF|MUTUAL\s*FUND|SIP|AMC|NACH|REDEMPT(?:ION)?|NAV|FOLIO|UNIT|ETF|CAMS|KFINTECH|BSE\s*STAR|MFU)\b/i;
const ISIN_RE = /\b(IN[EF][A-Z0-9]{9})/i;
const NON_ALNUM_RE = /[^a-z0-9\s]+/g;
const WS_RE = /\s+/g;

export function normalizeRegistryAlias(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(NON_ALNUM_RE, ' ')
    .replace(WS_RE, ' ')
    .trim();
}

export function normalizeTxDirection(direction) {
  const d = String(direction ?? '').toLowerCase().trim();
  if (d === 'credit' || d === 'cr') return 'cr';
  if (d === 'debit' || d === 'dr') return 'dr';
  return 'both';
}

export function shouldBypassRegistry(narration) {
  const text = String(narration ?? '').trim();
  if (!text) return true;
  if (TIER1_BYPASS_RE.test(text)) return true;
  const norm = normalizeRegistryAlias(text);
  if (!norm) return true;
  const tokens = norm.split(' ');
  const substantive = tokens.filter(
    (t) =>
      t.length >= 4 &&
      !AGGREGATOR_ONLY_TOKENS.has(t) &&
      !['hdfc', 'icici', 'sbin', 'utib', 'kkbk', 'yesb', 'airp', 'axis', 'kotak', 'shop', 'store', 'internal'].includes(t),
  );
  if (substantive.length === 0) return true;
  return false;
}

export function extractRegistryCandidates(row) {
  const narration = String(row?.description ?? row?.narration ?? row?.merchant_raw ?? '');
  if (shouldBypassRegistry(narration)) {
    return {aliases: [], isins: [], bypassed: true};
  }

  const isins = [];
  const isinMatch = ISIN_RE.exec(narration.toUpperCase());
  if (isinMatch) {
    isins.push(isinMatch[1].toLowerCase());
  }

  const aliasSet = new Set();
  const norm = normalizeRegistryAlias(narration);
  const tokens = norm.split(' ').filter((t) => t && !AGGREGATOR_ONLY_TOKENS.has(t));

  for (let n = 4; n >= 1; n--) {
    for (let i = 0; i <= tokens.length - n; i++) {
      const gram = tokens.slice(i, i + n).join(' ');
      if (gram.length < 4) continue;
      aliasSet.add(gram);
    }
  }

  for (const seg of narration.split('/')) {
    const sn = normalizeRegistryAlias(seg);
    if (sn.length >= 4 && !AGGREGATOR_ONLY_TOKENS.has(sn)) {
      aliasSet.add(sn);
    }
  }

  return {aliases: [...aliasSet], isins, bypassed: false};
}

export function directionMatches(entryDirection, txDirection) {
  const ed = normalizeTxDirection(entryDirection);
  const td = normalizeTxDirection(txDirection);
  if (ed === 'both' || td === 'both') return true;
  return ed === td;
}

export function isNseEquityAllowed(entry, row) {
  if (!entry || (entry.source !== 'nse_equity' && entry.source !== 'nse_sme')) return true;
  if (entry.match_mode === 'isin') return true;
  const txDir = normalizeTxDirection(row?.direction);
  if (txDir !== 'cr') return false;
  const rail = String(row?.payment_rail ?? '').toUpperCase().trim();
  const narr = String(row?.description ?? row?.narration ?? row?.merchant_raw ?? '');
  const isNach = rail === 'NACH' || /\bNACH\b/i.test(narr);
  return isNach || DIVIDEND_CUE_RE.test(narr);
}

export function isAmfiMfAllowed(entry, row) {
  if (!entry || entry.source !== 'amfi_mf') return true;
  if (entry.match_mode === 'isin') return true;
  const rail = String(row?.payment_rail ?? '').toUpperCase().trim();
  const narr = String(row?.description ?? row?.narration ?? row?.merchant_raw ?? '');
  if (rail === 'NACH') return true;
  return MF_CUE_RE.test(narr);
}

export function selectBestRegistryMatch(entries, row, options = {}) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const country = String(options.country ?? 'IN').toUpperCase().trim() || 'IN';
  const {aliases, isins, bypassed} = extractRegistryCandidates(row);
  if (bypassed) return null;
  const aliasSet = new Set(aliases);
  const isinSet = new Set(isins);

  const candidates = entries.filter((e) => {
    if (!e || e.is_active === false) return false;
    const isMatch =
      e.match_mode === 'isin'
        ? isinSet.has(String(e.alias_norm ?? '').toLowerCase())
        : aliasSet.has(String(e.alias_norm ?? '').toLowerCase());
    if (!isMatch) return false;
    if (e.match_mode !== 'isin' && e.country_code !== country && e.country_code !== 'GLOBAL') return false;
    if (!directionMatches(e.direction, row?.direction)) return false;
    if (!isNseEquityAllowed(e, row)) return false;
    if (!isAmfiMfAllowed(e, row)) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aCountry = a.country_code === country ? 0 : 1;
    const bCountry = b.country_code === country ? 0 : 1;
    if (aCountry !== bCountry) return aCountry - bCountry;
    const aPrio = SOURCE_PRIORITY[a.source] ?? 9;
    const bPrio = SOURCE_PRIORITY[b.source] ?? 9;
    if (aPrio !== bPrio) return aPrio - bPrio;
    const aLoc = Number(a.location_count ?? 1);
    const bLoc = Number(b.location_count ?? 1);
    if (aLoc !== bLoc) return bLoc - aLoc;
    return Number(b.confidence ?? 0) - Number(a.confidence ?? 0);
  });

  return candidates[0];
}

export function selectTopRegistryMatches(entries, row, options = {}) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 2;
  const country = String(options.country ?? 'IN').toUpperCase().trim() || 'IN';
  const {aliases, isins, bypassed} = extractRegistryCandidates(row);
  if (bypassed) return [];
  const aliasSet = new Set(aliases);
  const isinSet = new Set(isins);

  const candidates = entries.filter((e) => {
    if (!e || e.is_active === false) return false;
    const isMatch =
      e.match_mode === 'isin'
        ? isinSet.has(String(e.alias_norm ?? '').toLowerCase())
        : aliasSet.has(String(e.alias_norm ?? '').toLowerCase());
    if (!isMatch) return false;
    if (e.match_mode !== 'isin' && e.country_code !== country && e.country_code !== 'GLOBAL') return false;
    if (!directionMatches(e.direction, row?.direction)) return false;
    if (!isNseEquityAllowed(e, row)) return false;
    if (!isAmfiMfAllowed(e, row)) return false;
    return true;
  });

  if (candidates.length === 0) return [];

  candidates.sort((a, b) => {
    const aCountry = a.country_code === country ? 0 : 1;
    const bCountry = b.country_code === country ? 0 : 1;
    if (aCountry !== bCountry) return aCountry - bCountry;
    const aPrio = SOURCE_PRIORITY[a.source] ?? 9;
    const bPrio = SOURCE_PRIORITY[b.source] ?? 9;
    if (aPrio !== bPrio) return aPrio - bPrio;
    const aLoc = Number(a.location_count ?? 1);
    const bLoc = Number(b.location_count ?? 1);
    if (aLoc !== bLoc) return bLoc - aLoc;
    return Number(b.confidence ?? 0) - Number(a.confidence ?? 0);
  });

  const seen = new Set();
  const top = [];
  for (const c of candidates) {
    const key = `${String(c.display_name ?? '').toLowerCase()}|${c.personal_category}|${c.source}`;
    if (seen.has(key)) continue;
    seen.add(key);
    top.push(c);
    if (top.length >= limit) break;
  }
  return top;
}

export async function lookupMerchantRegistryHints(db, rows, options = {}) {
  const hints = new Map();
  if (!db || typeof db.rpc !== 'function' || !Array.isArray(rows) || rows.length === 0) {
    return {hints, failed: false};
  }
  const country = String(options.country ?? 'IN').toUpperCase().trim() || 'IN';
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 2;
  const allAliases = new Set();
  const allIsins = new Set();

  for (let i = 0; i < rows.length; i++) {
    const {aliases, isins, bypassed} = extractRegistryCandidates(rows[i]);
    if (bypassed) continue;
    for (const a of aliases) allAliases.add(a);
    for (const isin of isins) allIsins.add(isin);
  }

  if (allAliases.size === 0 && allIsins.size === 0) return {hints, failed: false};

  try {
    const {data, error} = await db.rpc('lookup_public_merchants', {
      p_aliases: [...allAliases],
      p_isins: [...allIsins],
      p_country: country,
    });
    if (error) {
      return {hints: new Map(), failed: true};
    }
    if (!Array.isArray(data) || data.length === 0) {
      return {hints, failed: false};
    }
    for (let i = 0; i < rows.length; i++) {
      const top = selectTopRegistryMatches(data, rows[i], {country, limit});
      if (top.length > 0) hints.set(i, top);
    }
    return {hints, failed: false};
  } catch {
    return {hints: new Map(), failed: true};
  }
}

export async function lookupMerchantRegistryBatch(db, rows, options = {}) {
  const {hints} = await lookupMerchantRegistryHints(db, rows, {...options, limit: 1});
  const resultMap = new Map();
  for (const [idx, list] of hints.entries()) {
    if (list.length > 0) resultMap.set(idx, list[0]);
  }
  return resultMap;
}
