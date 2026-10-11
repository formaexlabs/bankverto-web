import assert from 'node:assert/strict';
import {invoiceAgingStatus,localCalendarDay} from '../lib/ca-invoice-aging.ts';

const today='2026-10-11',matched=new Set(['paid']);
const state=(id,due_date)=>invoiceAgingStatus({id,due_date},matched,today);
assert.equal(state('paid','2026-01-01'),'matched','approved match overrides stale due date');
assert.equal(state('overdue','2026-10-10'),'overdue');
assert.equal(state('today','2026-10-11'),'due_soon');
assert.equal(state('plus7','2026-10-18'),'due_soon');
assert.equal(state('plus8','2026-10-19'),'unmatched');
assert.equal(state('none',null),'unmatched');
assert.equal(invoiceAgingStatus({id:'edge',due_date:'2027-01-01'},new Set(),'2026-12-26'),'due_soon','year-boundary date arithmetic');
assert.equal(invoiceAgingStatus({id:'edge',due_date:'2028-03-01'},new Set(),'2028-02-25'),'due_soon','leap-day date arithmetic');
assert.equal(localCalendarDay(new Date(2026,9,11)),today,'browser local calendar day is explicit');
console.log('PASS manager-confirmed matches override due dates; overdue and seven-day queues handle calendar boundaries');
