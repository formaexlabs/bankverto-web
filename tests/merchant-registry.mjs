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
