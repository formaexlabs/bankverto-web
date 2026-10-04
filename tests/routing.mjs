import assert from 'node:assert/strict';
import {isProtectedPage,safeReturnTo} from '../lib/navigation.ts';

for(const path of ['/accounts','/budgets','/reports','/subscriptions','/ca/invite/accept','/statements/example']){
 assert.equal(isProtectedPage(path),true,path);
}
for(const value of ['https://evil.example/ca','//evil.example/ca','/\\evil.example/ca','/api/upload','/login?next=/ca','/auth/callback','/ca\n']){
 assert.equal(safeReturnTo(value),'/workspaces',value);
}
assert.equal(safeReturnTo('/ca/invite/accept?token=abcd'),'/ca/invite/accept?token=abcd');
assert.equal(safeReturnTo('/transactions?page=3#review'),'/transactions?page=3#review');
assert.equal(isProtectedPage('/privacy'),false);
assert.equal(isProtectedPage('/ca-not-a-route'),false);
console.log('PASS protected planning routes and safe deep-link destinations');
