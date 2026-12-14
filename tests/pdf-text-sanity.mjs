import assert from 'node:assert/strict';
import test from 'node:test';
import {assessPdfPageTextSanity} from '../lib/processing/pdf-text-sanity.ts';

test('assessPdfPageTextSanity rejects empty and whitespace-only text', () => {
  assert.equal(assessPdfPageTextSanity('').sane, false);
  assert.equal(assessPdfPageTextSanity('   \n\t  ').sane, false);
  assert.equal(assessPdfPageTextSanity('').reason, 'empty');
});

test('assessPdfPageTextSanity rejects CID font / mojibake replacement and PUA characters', () => {
  const garbled = '12/04/2026 \uFFFD\uFFFD\uFFFD\uE001\uE002\uE003\uFFFD\uFFFD 450.00';
  const result = assessPdfPageTextSanity(garbled);
  assert.equal(result.sane, false);
  assert.equal(result.reason, 'mojibake_chars');
});

test('assessPdfPageTextSanity rejects low alphanumeric ratio symbol soup', () => {
  const symbolSoup = '@@@###$$$%%%^^^&&&***((()))___+++===~~~```|||///\\\\\\';
  const result = assessPdfPageTextSanity(symbolSoup);
  assert.equal(result.sane, false);
  assert.equal(result.reason, 'low_alphanumeric_ratio');
});

test('assessPdfPageTextSanity rejects substantial text with no financial date or amount patterns', () => {
  const noPatterns = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const result = assessPdfPageTextSanity(noPatterns);
  assert.equal(result.sane, false);
  assert.equal(result.reason, 'no_financial_patterns');
});

test('assessPdfPageTextSanity accepts valid bank statement text with dates and amounts', () => {
  const validText = '01/04/2026 UPI/123456789/SWIGGY 450.00 DR 12,450.00 CR';
  const result = assessPdfPageTextSanity(validText);
  assert.equal(result.sane, true);
  assert.equal(result.reason, 'ok');
  assert.equal(result.hasFinancialPattern, true);
});
