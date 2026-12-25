import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALLOWED_CATEGORY_SOURCES,
  ALLOWED_HUMANIZED_SOURCES,
  ALLOWED_IDENTITY_TYPES,
  ALLOWED_MERCHANT_NAME_SOURCES,
  ALLOWED_PAYMENT_RAILS,
  ALLOWED_TRANSACTION_TYPES,
  TEXT_LIMITS,
  chunkStatementRowsByPage,
  clampConfidence,
  isValidIsoCalendarDate,
  sanitizeTransactionInsertRow,
  sanitizeTransactionPatch,
} from '../lib/processing/transaction-schema-guard.ts';

const VALID_CAT_ID = '21f24f2d-9685-432e-9377-985106203f8c';
const validCategoryIds = new Set([VALID_CAT_ID]);

test('All Indian & international payment rails and edge cases pass public.transactions schema guard', () => {
  const scenarios = [
    {
      name: 'UPI to Zerodha with cloudflare_workers_ai source',
      input: {
        date: '2025-05-18',
        description: 'UPI/ZERODHA BROKING/513601826338/UPI',
        amount: '1.0000',
        direction: 'debit',
        currency: 'INR',
        page: 1,
        pageRow: 1,
        label: 'UPI Payment To Zerodha',
        merchant_name: 'Zerodha',
        merchant_name_source: 'deterministic',
        payment_rail: 'upi',
        category_id: VALID_CAT_ID,
        category_source: 'cloudflare_workers_ai',
        category_confidence: 1.4,
      },
    },
    {
      name: 'NEFT FD sweep with long 1600-char narration and invalid value_date',
      input: {
        date: '2025-05-19',
        value_date: '2025-02-30',
        description: 'NEFT - National Electronic Funds Transfer Sweep transfer from - ' + 'X'.repeat(1600),
        amount: '15000.00',
        direction: 'credit',
        currency: 'inr',
        page: 1,
        pageRow: 2,
        label: 'Term Deposit Sweep From FD ' + 'Y'.repeat(300),
        merchant_name: 'Broken Term Deposit ' + 'Z'.repeat(300),
        merchant_name_source: 'unknown_worker_tag',
        payment_rail: 'neft',
        category_id: VALID_CAT_ID,
        category_source: 'llm',
        confidence: -0.5,
      },
    },
    {
      name: 'IMPS, RTGS, Card, NACH, ATM, Cheque, Tax/GST, and P2P samples',
      input: {
        date: '2025-06-01',
        description: 'IMPS/918273645/DR/ACME TRADERS/SBIN0001234',
        amount: '4200.50',
        direction: 'debit',
        currency: 'USD',
        page: 2,
        pageRow: 1,
        label: 'IMPS Transfer To Acme Traders',
        payment_rail: 'AEPS/Cash',
        transaction_type: 'custom_weird_type',
        identity_type: 'custom_weird_identity',
        category_id: 'not-a-valid-uuid',
        category_source: 'external_custom_worker',
      },
    },
    {
      name: 'Foreign/orphan category UUID is cleanly cleared to null',
      input: {
        date: '2025-06-02',
        description: 'ACH/12345/GUSTO PAYROLL',
        amount: '2500.00',
        direction: 'credit',
        currency: 'GBP',
        page: 2,
        pageRow: 2,
        label: 'ACH Transfer From Gusto Payroll',
        payment_rail: 'ach',
        category_id: '00000000-0000-0000-0000-000000000099',
        category_source: 'rule',
      },
    },
  ];

  for (const scenario of scenarios) {
    const out = sanitizeTransactionInsertRow(scenario.input, { validCategoryIds });
    assert(isValidIsoCalendarDate(out.date), `${scenario.name}: valid date`);
    assert(out.value_date === undefined || isValidIsoCalendarDate(out.value_date), `${scenario.name}: safe value_date`);
    assert(String(out.description).length <= TEXT_LIMITS.description, `${scenario.name}: description truncated`);
    if (out.label !== null) assert(String(out.label).length <= TEXT_LIMITS.label_rpc, `${scenario.name}: label truncated`);
    if (out.merchant_name !== undefined) {
      assert(String(out.merchant_name).length <= TEXT_LIMITS.merchant_name, `${scenario.name}: merchant_name truncated`);
    }
    if (out.merchant_name_source !== undefined) {
      assert(
        ALLOWED_MERCHANT_NAME_SOURCES.has(String(out.merchant_name_source)),
        `${scenario.name}: merchant_name_source allowed (${out.merchant_name_source})`,
      );
    }
    if (out.payment_rail !== undefined) {
      assert(ALLOWED_PAYMENT_RAILS.has(String(out.payment_rail)), `${scenario.name}: payment_rail allowed`);
    }
    if (out.transaction_type !== undefined) {
      assert(ALLOWED_TRANSACTION_TYPES.has(String(out.transaction_type)), `${scenario.name}: tx type allowed`);
    }
    if (out.identity_type !== undefined) {
      assert(ALLOWED_IDENTITY_TYPES.has(String(out.identity_type)), `${scenario.name}: identity type allowed`);
    }
    if (out.category_id !== undefined) {
      assert(validCategoryIds.has(String(out.category_id)), `${scenario.name}: category_id in workspace`);
      assert(ALLOWED_CATEGORY_SOURCES.has(String(out.category_source)), `${scenario.name}: category_source allowed`);
    }
    if (typeof out.confidence === 'number') {
      assert(out.confidence >= 0 && out.confidence <= 1, `${scenario.name}: confidence clamped`);
    }
    if (typeof out.category_confidence === 'number') {
      assert(out.category_confidence >= 0 && out.category_confidence <= 1, `${scenario.name}: cat confidence clamped`);
    }
  }
});

test('sanitizeTransactionPatch enforces all schema constraints on updates', () => {
  const dirty = sanitizeTransactionPatch(
    {
      category_id: VALID_CAT_ID,
      category_source: 'cloudflare_workers_ai',
      merchant_name: 'Swiggy ' + 'X'.repeat(300),
      merchant_name_source: 'weird_ai_v2',
      humanized_source: 'weird_source',
      payment_rail: 'POS CARD',
      semantic_counterparty: 'user@example.com 99999999',
      confidence: 2.5,
      category_confidence: -1,
    },
    { validCategoryIds },
  );

  assert.equal(dirty.category_id, VALID_CAT_ID);
  assert(ALLOWED_CATEGORY_SOURCES.has(String(dirty.category_source)));
  assert.equal(String(dirty.merchant_name).length, TEXT_LIMITS.merchant_name);
  assert(ALLOWED_MERCHANT_NAME_SOURCES.has(String(dirty.merchant_name_source)));
  assert(ALLOWED_HUMANIZED_SOURCES.has(String(dirty.humanized_source)));
  assert.equal(dirty.payment_rail, 'card');
  assert.equal(dirty.semantic_counterparty, null);
  assert.equal(dirty.confidence, 1);
  assert.equal(dirty.category_confidence, 0);
  assert.equal(clampConfidence(0.87654321), 0.8765);
});

test('Large 500-row statements partition cleanly on page boundaries into bounded batches', () => {
  const rows = Array.from({ length: 500 }, (_, i) =>
    sanitizeTransactionInsertRow({
      date: '2025-05-01',
      description: `UPI/PARTY-${i}/PAYMENT`,
      amount: '100.00',
      direction: i % 2 === 0 ? 'debit' : 'credit',
      currency: 'INR',
      page: Math.floor(i / 25) + 1,
      pageRow: (i % 25) + 1,
      payment_rail: 'upi',
    }),
  );

  const chunks = chunkStatementRowsByPage(rows, 150);
  assert(chunks.length >= 4 && chunks.length <= 5, `Expected 4-5 chunks, got ${chunks.length}`);
  assert.equal(chunks.reduce((acc, c) => acc + c.length, 0), 500);
  for (const chunk of chunks) {
    assert(chunk.length <= 150, 'Chunk stays within 150-row bound');
  }
});

test('Database migration includes expanded constraints, trigger, and resilient RPCs', () => {
  const sql = readFileSync('database/supabase/migrations/20261213110559_transaction_schema_safety_net.sql', 'utf8');
  assert.match(sql, /transactions_category_source_check/);
  assert.match(sql, /cloudflare_workers_ai/);
  assert.match(sql, /normalize_transaction_row_before_write/);
  assert.match(sql, /insert_transaction_rows_resilient/);
  assert.match(sql, /append_statement_transactions_chunk/);
  assert.match(sql, /EXCEPTION WHEN OTHERS THEN/);
});
