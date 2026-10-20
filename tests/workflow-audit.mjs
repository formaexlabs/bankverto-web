import assert from 'node:assert/strict';
import {filterRangeError,validCalendarDate} from '../lib/transaction-filters.ts';
import {assistantReply} from '../lib/assistant-reply.ts';
import {equalDecimals,formatCurrencyDisplay} from '../lib/decimal-format.ts';

assert.equal(formatCurrencyDisplay('9007199254740993.01','USD'),'USD 9,007,199,254,740,993.01');
assert.equal(formatCurrencyDisplay('2755.1700','INR'),'INR 2,755.17');
assert.equal(formatCurrencyDisplay('1234567.890123','INR'),'INR 12,34,567.890123');
assert.equal(formatCurrencyDisplay('0.0001','USD'),'USD 0.0001');
assert.equal(formatCurrencyDisplay('-19.0000','USD'),'USD -19.00');
assert.equal(formatCurrencyDisplay('7.24','XXX'),'7.24 (currency unknown)');

// A one-paise change can disappear when source decimals are converted to Number.
assert.equal(Number('9007199254740993.01'),Number('9007199254740993.02'));
assert.equal(equalDecimals('9007199254740993.01','9007199254740993.02'),false);
assert.equal(equalDecimals('0.10000000000000000001','0.10000000000000000002'),false);
assert.equal(equalDecimals('00199.0000','199'),true);
assert.equal(equalDecimals('-0.00','0'),true);
assert.equal(equalDecimals('-199.01','199.01'),false);
assert.equal(equalDecimals('199.00','199.01'),false);

assert.equal(validCalendarDate('2024-02-29'),true);
assert.equal(validCalendarDate('2026-02-29'),false);
assert.equal(validCalendarDate('2026-04-31'),false);
const range={from:'2026-01-01',to:'2026-01-31',min:'0',max:'1000.125'};
assert.equal(filterRangeError(range),'');
assert.match(filterRangeError({...range,min:'1001'}),/minimum amount/);
assert.match(filterRangeError({...range,from:'2026-02-01'}),/start date/);
assert.match(filterRangeError({...range,min:'-1'}),/non-negative/);
assert.match(filterRangeError({...range,min:'1e3'}),/non-negative/);
assert.match(filterRangeError({...range,to:'2026-02-30'}),/calendar dates/);

const scope={from:'2026-01-02',to:'2026-04-01',historyDays:90,tier:'basic'};
for(const invalid of [null,{}, {provider:'cloudflare_workers_ai',answer:{}},{provider:'cloudflare_workers_ai',answer:''},{provider:'cloudflare_workers_ai',answer:'x'.repeat(16001)}]){
 const reply=assistantReply(invalid,'Exact calculated summary',scope);
 assert.equal(reply.answer,'Exact calculated summary');
 assert.equal(reply.provider,'deterministic');
 assert.deepEqual(reply.date_range,{from:scope.from,to:scope.to});
}
const result=assistantReply({provider:'cloudflare_workers_ai',answer:' Valid answer ',date_range:{from:'invented'},secret:'not public'},'Fallback',scope);
assert.equal(result.answer,'Valid answer');
assert.equal(result.provider,'cloudflare_workers_ai');
assert.deepEqual(result.date_range,{from:scope.from,to:scope.to});
assert.equal('secret' in result,false);
console.log('PASS calendar/range validation, assistant fallback safety and authoritative date scope');
