import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isProtectedPage,safeReturnTo} from '../lib/navigation.ts';
import {caWorkspaceHref} from '../lib/ca-navigation.ts';
import {caPageAccess} from '../lib/ca-page-access.ts';

for(const path of ['/accounts','/budgets','/reports','/subscriptions','/ca/invite/accept','/statements/example']){
 assert.equal(isProtectedPage(path),true,path);
}
for(const value of ['https://evil.example/ca','//evil.example/ca','/\\evil.example/ca','/api/upload','/login?next=/ca','/auth/callback','/ca\n']){
 assert.equal(safeReturnTo(value),'/dashboard',value);
}
assert.equal(safeReturnTo('/ca/invite/accept?token=abcd'),'/ca/invite/accept?token=abcd');
assert.equal(safeReturnTo('/transactions?page=3#review'),'/transactions?page=3#review');
assert.equal(isProtectedPage('/privacy'),false);
assert.equal(isProtectedPage('/support'),false);
assert.equal(isProtectedPage('/ca/support'),true);
assert.equal(safeReturnTo('/support'),'/dashboard');
assert.equal(isProtectedPage('/ca-not-a-route'),false);
assert.equal(caWorkspaceHref('/ca/documents','workspace-a'),'/ca/documents?workspaceId=workspace-a');
assert.equal(caWorkspaceHref('/pricing?family=ca#plans','workspace-a'),'/pricing?family=ca&workspaceId=workspace-a#plans');
assert.equal(caWorkspaceHref('/ca/upload?clientId=client-a','workspace-a'),'/ca/upload?clientId=client-a&workspaceId=workspace-a');
assert.equal(caWorkspaceHref('/ca?workspaceId=workspace-b','workspace-a'),'/ca?workspaceId=workspace-b');
assert.equal(caWorkspaceHref('/transactions','workspace-a'),'/transactions');
assert.equal(caWorkspaceHref('//example.org/ca','workspace-a'),'//example.org/ca');
console.log('PASS protected planning routes and safe deep-link destinations');
assert.equal(caPageAccess('/ca/invite/accept',null,[]),'retired');
assert.equal(caPageAccess('/ca/clients',null,[]),'missing');
assert.equal(caPageAccess('/ca/documents','removed',[{workspace_id:'available'}]),'selection_required');
assert.equal(caPageAccess('/ca/documents','available',[{workspace_id:'available'}]),'ready');
assert.equal(caPageAccess('/ca',null,[{workspace_id:'available'}]),'ready');
console.log('PASS retired feature redirect, missing practice and unavailable workspace routing');

const {statementHref,settingsHref}=await import('../lib/workspace-routes.ts');
assert.equal(statementHref('doc','ca','practice-a'),'/ca/documents/doc?workspaceId=practice-a');
assert.equal(statementHref('doc','personal'),'/statements/doc');
assert.throws(()=>statementHref('doc','ca'),/require a workspace/);
assert.equal(settingsHref('ca','practice-a'),'/ca/settings?workspaceId=practice-a');
assert.equal(settingsHref('personal'),'/settings');
console.log('PASS isolated statement and settings destinations');

assert.equal(safeReturnTo('/policies'),'/dashboard');
assert.equal(isProtectedPage('/policies'),false);

const {workspaceResumeDestination}=await import('../lib/workspace-resume.ts');
const scope='11111111-1111-4111-8111-111111111111';
assert.equal(workspaceResumeDestination('personal','personal-id',undefined,[],false),'/dashboard');
assert.equal(workspaceResumeDestination('personal',null,undefined,[],false),null);
assert.equal(workspaceResumeDestination('ca','personal-id',scope,[{workspace_id:scope,role:'admin'}],false),'/ca?workspaceId='+scope);
assert.equal(workspaceResumeDestination('ca','personal-id',scope,[{workspace_id:scope,role:'client'}],false),'/ca/portal?workspaceId='+scope);
assert.equal(workspaceResumeDestination('ca','personal-id',scope,[{workspace_id:'other',role:'owner'}],false),null);
assert.equal(workspaceResumeDestination('ca','personal-id',scope,[{workspace_id:scope,role:'admin'}],true),null);
assert.equal(safeReturnTo('/ca/requests?workspaceId='+scope+'&token=secret'),'/ca/requests?workspaceId='+scope+'&token=secret');
assert.equal(safeReturnTo('/ca/invite/accept?workspaceId='+scope+'&token=secret'),'/ca/invite/accept?workspaceId='+scope+'&token=secret');
console.log('PASS remembered workspace requires active membership, explicit choice bypass and retired-token removal');

const createWorkspaceSource=fs.readFileSync('app/(app)/workspaces/CreateWorkspace.tsx','utf8');
const workspaceChoiceSource=fs.readFileSync('app/(app)/workspaces/WorkspaceChoice.tsx','utf8');
assert.match(createWorkspaceSource,/\/ca\/clients\?workspaceId=/,'CreateWorkspace redirects directly to /ca/clients');
assert.doesNotMatch(createWorkspaceSource,/router\.push\(\s*[`'"]\/ca\?/,'CreateWorkspace must not push to public /ca');
assert.match(workspaceChoiceSource,/\/ca\/clients\?workspaceId=/,'WorkspaceChoice links directly to /ca/clients');
console.log('PASS CA workspace creation and entry route directly to /ca/clients');
