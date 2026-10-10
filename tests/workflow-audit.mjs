import assert from 'node:assert/strict';
import {filterRangeError,validCalendarDate} from '../lib/transaction-filters.ts';
import {assistantReply} from '../lib/assistant-reply.ts';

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
