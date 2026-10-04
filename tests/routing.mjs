import assert from 'node:assert/strict';
import {isProtectedPage,safeReturnTo} from '../lib/navigation.ts';
import {caWorkspaceHref} from '../lib/ca-navigation.ts';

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
assert.equal(caWorkspaceHref('/ca/documents','workspace-a'),'/ca/documents?workspaceId=workspace-a');
assert.equal(caWorkspaceHref('/pricing?family=ca#plans','workspace-a'),'/pricing?family=ca&workspaceId=workspace-a#plans');
assert.equal(caWorkspaceHref('/ca/upload?clientId=client-a','workspace-a'),'/ca/upload?clientId=client-a&workspaceId=workspace-a');
assert.equal(caWorkspaceHref('/ca?workspaceId=workspace-b','workspace-a'),'/ca?workspaceId=workspace-b');
assert.equal(caWorkspaceHref('/transactions','workspace-a'),'/transactions');
assert.equal(caWorkspaceHref('//example.org/ca','workspace-a'),'//example.org/ca');
console.log('PASS protected planning routes and safe deep-link destinations');
