import assert from 'node:assert/strict';
import test from 'node:test';
import {balanceSuggestions} from '../lib/statement-evidence.ts';

const row = (statement_sequence, running_balance) => ({statement_sequence, running_balance, amount: null, direction: null, currency: 'INR', description: 'x', transaction_date: '2026-09-21', review_pending_fields: ['amount', 'direction']});

test('suggests amounts from the neighbouring running balance, including a pending neighbour', () => {
  const previous = new Map([[573, '13010.68']]);
  assert.deepEqual(balanceSuggestions([row(574, '13008.68'), row(575, '13006.68')], previous, 'asc'), {
    574: {amount: '2.00', direction: 'debit'},
    575: {amount: '2.00', direction: 'debit'},
  });
});

test('suggests nothing without a printed order or a neighbouring balance', () => {
  assert.deepEqual(balanceSuggestions([row(574, '13008.68')], new Map([[573, '13010.68']]), undefined), {});
  assert.deepEqual(balanceSuggestions([row(574, '13008.68')], new Map(), 'asc'), {});
});
