import assert from 'node:assert/strict';
import test from 'node:test';
import {
  lookupMerchantRegistryBatch,
  selectBestRegistryMatch,
  shouldBypassRegistry,
} from '../lib/processing/merchant-registry.mjs';

const SAMPLE_ENTRIES = [
  {
    alias_norm: 'samplemart',
    display_name: 'SampleMart Global',
    match_mode: 'exact',
    direction: 'dr',
    country_code: 'GLOBAL',
    region: 'GLOBAL',
    personal_category: 'Shopping',
    ca_category: 'Shopping',
    mcc_code: '5999',
    source: 'pointspick_mcc',
    confidence: 0.95,
    location_count: 100,
    raw_category: 'retail',
  },
  {
    alias_norm: 'samplemart',
    display_name: 'SampleMart India',
    match_mode: 'exact',
    direction: 'dr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Groceries',
    ca_category: 'Groceries',
    mcc_code: '5411',
    source: 'overture_in',
    confidence: 0.92,
    location_count: 42,
    raw_category: 'supermarket',
  },
  {
    alias_norm: 'ine999z01019',
    display_name: 'Acme Motors Limited',
    match_mode: 'isin',
    direction: 'cr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Dividends & Returns',
    ca_category: 'Dividends & Returns',
    mcc_code: null,
    source: 'nse_equity',
    confidence: 0.99,
    location_count: 1,
    raw_category: 'nse_eq_isin',
  },
  {
    alias_norm: 'acme motors',
    display_name: 'Acme Motors Limited',
    match_mode: 'exact',
    direction: 'cr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Dividends & Returns',
    ca_category: 'Dividends & Returns',
    mcc_code: null,
    source: 'nse_equity',
    confidence: 0.96,
    location_count: 1,
    raw_category: 'nse_eq_name',
  },
  {
    alias_norm: 'state bank of india',
    display_name: 'State Bank of India',
    match_mode: 'exact',
    direction: 'cr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Dividends & Returns',
    ca_category: 'Dividends & Returns',
    mcc_code: null,
    source: 'nse_equity',
    confidence: 0.96,
    location_count: 1,
    raw_category: 'nse_eq_name',
  },
];

test('batch lookup makes one RPC call and prioritizes IN over GLOBAL', async () => {
  let rpcCalls = 0;
  const db = {
    async rpc(fn, args) {
      rpcCalls++;
      assert.equal(fn, 'lookup_public_merchants');
      assert.equal(args.p_country, 'IN');
      return {data: SAMPLE_ENTRIES, error: null};
    },
  };
  const rows = [
    {description: 'UPI/DR/123/SAMPLEMART/HDFC/samplemart/01', direction: 'debit'},
    {description: 'NACH/ACMEMOTORS/INE999Z01019123456', direction: 'credit', payment_rail: 'NACH'},
  ];
  const map = await lookupMerchantRegistryBatch(db, rows, {country: 'IN'});
  assert.equal(rpcCalls, 1);
  assert.equal(map.get(0)?.display_name, 'SampleMart India');
  assert.equal(map.get(0)?.personal_category, 'Groceries');
  assert.equal(map.get(1)?.personal_category, 'Dividends & Returns');
});

test('nse_equity allows ISIN and NACH/dividend credits but blocks plain NEFT/IMPS credits', () => {
  const isinHit = selectBestRegistryMatch(SAMPLE_ENTRIES, {
    description: 'NACH/ACMEMOTORS/INE999Z010190001',
    direction: 'credit',
  });
  assert.equal(isinHit?.personal_category, 'Dividends & Returns');
  assert.equal(isinHit?.match_mode, 'isin');

  const nachHit = selectBestRegistryMatch(SAMPLE_ENTRIES, {
    description: 'NACH/INT DIV/ACME MOTORS/2026',
    direction: 'credit',
    payment_rail: 'NACH',
  });
  assert.equal(nachHit?.personal_category, 'Dividends & Returns');

  const plainNeft = selectBestRegistryMatch(SAMPLE_ENTRIES, {
    description: 'NEFT/CR/12345/STATE BANK OF INDIA/TRANSFER',
    direction: 'credit',
    payment_rail: 'NEFT',
  });
  assert.equal(plainNeft, null);

  const plainImps = selectBestRegistryMatch(SAMPLE_ENTRIES, {
    description: 'IMPS/CR/98765/ACME MOTORS/REFUND',
    direction: 'credit',
    payment_rail: 'IMPS',
  });
  assert.equal(plainImps, null);
});

test('Tier 1 events (UPI/REV, BLKIFT, vyapar.) are bypassed', () => {
  assert.equal(shouldBypassRegistry('UPI/REV/123/ZERODHA/HDFC/zerodha/001'), true);
  assert.equal(shouldBypassRegistry('BLKIFT/10012026/INTERNAL'), true);
  assert.equal(shouldBypassRegistry('UPI/DR/123/SHOP/HDFC/vyapar./UPI'), true);
  assert.equal(selectBestRegistryMatch(SAMPLE_ENTRIES, {
    description: 'UPI/REV/123/SAMPLEMART/HDFC/samplemart/001',
    direction: 'credit',
  }), null);
});

test('direction mismatch is rejected', () => {
  const creditOnDebitOnly = selectBestRegistryMatch(SAMPLE_ENTRIES, {
    description: 'UPI/CR/123/SAMPLEMART/HDFC/samplemart/01',
    direction: 'credit',
  });
  assert.equal(creditOnDebitOnly, null);
});

test('fail-open when RPC errors or throws', async () => {
  const errDb = {
    async rpc() {
      return {data: null, error: {message: 'timeout'}};
    },
  };
  const throwDb = {
    async rpc() {
      throw new Error('network down');
    },
  };
  const rows = [{description: 'UPI/DR/123/SAMPLEMART/HDFC/samplemart/01', direction: 'debit'}];
  assert.equal((await lookupMerchantRegistryBatch(errDb, rows)).size, 0);
  assert.equal((await lookupMerchantRegistryBatch(throwDb, rows)).size, 0);
});

test('Phase 2: nse_sme, amfi_mf ISIN/SIP gates, and curated source priority over overture_in', () => {
  const phase2Entries = [
    {alias_norm: 'sample sme corp', display_name: 'Sample SME Corp', match_mode: 'exact', direction: 'cr', country_code: 'IN', region: 'APAC', personal_category: 'Dividends & Returns', ca_category: 'Dividends & Returns', mcc_code: null, source: 'nse_sme', confidence: 0.95, location_count: 1, raw_category: 'nse_sme_name'},
    {alias_norm: 'inf109k01be3', display_name: 'Sample Equity Fund', match_mode: 'isin', direction: 'both', country_code: 'IN', region: 'APAC', personal_category: 'Investments', ca_category: 'Investments', mcc_code: '6211', source: 'amfi_mf', confidence: 0.99, location_count: 1, raw_category: 'amfi_isin'},
    {alias_norm: 'sample equity fund', display_name: 'Sample Equity Fund', match_mode: 'exact', direction: 'both', country_code: 'IN', region: 'APAC', personal_category: 'Investments', ca_category: 'Investments', mcc_code: '6211', source: 'amfi_mf', confidence: 0.92, location_count: 1, raw_category: 'amfi_scheme'},
    {alias_norm: 'bajaj finance', display_name: 'Bajaj Finance Branch', match_mode: 'exact', direction: 'dr', country_code: 'IN', region: 'APAC', personal_category: 'Shopping', ca_category: 'Shopping', mcc_code: '5999', source: 'overture_in', confidence: 0.95, location_count: 500, raw_category: 'retail'},
    {alias_norm: 'bajaj finance', display_name: 'Bajaj Finance', match_mode: 'exact', direction: 'dr', country_code: 'IN', region: 'APAC', personal_category: 'Loans & EMIs', ca_category: 'Loans & EMIs', mcc_code: '6012', source: 'curated_nbfc_in', confidence: 0.99, location_count: 1, raw_category: 'nbfc_lender'},
    {alias_norm: 'tradetro', display_name: 'Tradetron Overture', match_mode: 'exact', direction: 'dr', country_code: 'IN', region: 'APAC', personal_category: 'Shopping', ca_category: 'Shopping', mcc_code: '5999', source: 'overture_in', confidence: 0.9, location_count: 10, raw_category: 'store'},
    {alias_norm: 'tradetro', display_name: 'Tradetron', match_mode: 'exact', direction: 'dr', country_code: 'IN', region: 'APAC', personal_category: 'Investments', ca_category: 'Investments', mcc_code: '6211', source: 'curated_descriptor', confidence: 0.99, location_count: 1, raw_category: 'descriptor_broker'},
    {alias_norm: 'raise se', display_name: 'Raise Securities', match_mode: 'exact', direction: 'dr', country_code: 'IN', region: 'APAC', personal_category: 'Investments', ca_category: 'Investments', mcc_code: '6211', source: 'curated_descriptor', confidence: 0.99, location_count: 1, raw_category: 'descriptor_broker'},
    {alias_norm: 'indiaideas', display_name: 'IndiaIdeas (BillDesk Gateway)', match_mode: 'exact', direction: 'both', country_code: 'IN', region: 'APAC', personal_category: 'Transfers', ca_category: 'Transfers', mcc_code: null, source: 'curated_descriptor', confidence: 0.99, location_count: 1, raw_category: 'descriptor_gateway'},
  ];

  // nse_sme allows NACH credit, blocks plain NEFT credit
  assert.equal(
    selectBestRegistryMatch(phase2Entries, {description: 'NACH/CR/SAMPLE SME CORP', direction: 'credit', payment_rail: 'nach'})?.personal_category,
    'Dividends & Returns',
  );
  assert.equal(
    selectBestRegistryMatch(phase2Entries, {description: 'NEFT/CR/SAMPLE SME CORP/TRANSFER', direction: 'credit', payment_rail: 'neft'}),
    null,
  );

  // amfi_mf allows INF ISIN and SIP/MF cue, blocks plain P2P/bank text
  assert.equal(
    selectBestRegistryMatch(phase2Entries, {description: 'NACH/CR/SAMPLE/INF109K01BE3', direction: 'credit'})?.source,
    'amfi_mf',
  );
  assert.equal(
    selectBestRegistryMatch(phase2Entries, {description: 'UPI/DR/123/SIP SAMPLE EQUITY FUND/UPI', direction: 'debit'})?.personal_category,
    'Investments',
  );
  assert.equal(
    selectBestRegistryMatch(phase2Entries, {description: 'NEFT/CR/SAMPLE EQUITY FUND/TRANSFER', direction: 'credit', payment_rail: 'neft'}),
    null,
  );

  // curated_nbfc_in & curated_descriptor outrank overture_in
  const bajaj = selectBestRegistryMatch(phase2Entries, {description: 'NACH/DR/BAJAJ FINANCE/EMI', direction: 'debit'});
  assert.equal(bajaj?.source, 'curated_nbfc_in');
  assert.equal(bajaj?.personal_category, 'Loans & EMIs');

  const tradetro = selectBestRegistryMatch(phase2Entries, {description: 'UPI/DR/123/TRADETRO/UPI', direction: 'debit'});
  assert.equal(tradetro?.source, 'curated_descriptor');
  assert.equal(tradetro?.personal_category, 'Investments');

  const raiseSe = selectBestRegistryMatch(phase2Entries, {description: 'UPI/DR/123/RAISE SE/UPI', direction: 'debit'});
  assert.equal(raiseSe?.source, 'curated_descriptor');
  assert.equal(raiseSe?.personal_category, 'Investments');
});
