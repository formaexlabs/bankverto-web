import assert from 'node:assert/strict';
import {budgetCommitment} from '../lib/personal-commitments.ts';
const rows=[
 {merchant_name:'One',currency:'INR',category_id:'a',estimated_date:'2026-11-29',amount:'123.4567'},
 {merchant_name:'Two',currency:'USD',category_id:'a',estimated_date:'2026-11-29',amount:'999'},
 {merchant_name:'Three',currency:'INR',category_id:'b',estimated_date:'2026-11-30',amount:'10'},
 {merchant_name:'Next month',currency:'INR',category_id:'a',estimated_date:'2026-12-01',amount:'500'}
];
assert.deepEqual(budgetCommitment(rows,'2026-11',{currency:'INR',category_id:'a',remaining:'200'}),{committed:'123.4567',discretionary:'76.5433'});
assert.deepEqual(budgetCommitment(rows,'2026-11',{currency:'INR',category_id:null,remaining:'120'}),{committed:'133.4567',discretionary:'-13.4567'});
console.log('PASS category, month and currency-scoped exact subscription commitments');
