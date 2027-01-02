import stylesheetContract from './stylesheet-contract.cjs';
const {styleSection}=stylesheetContract;
import fs from 'node:fs';
import assert from 'node:assert/strict';

const proxy=fs.readFileSync('proxy.ts','utf8');
const browser=fs.readFileSync('lib/supabase/browser.ts','utf8');
const server=fs.readFileSync('lib/supabase/server.ts','utf8');
const cookieOptions=fs.readFileSync('lib/supabase/cookie-options.ts','utf8');
const shell=fs.readFileSync('app/components/PersistentShell.tsx','utf8');
const settings=fs.readFileSync('app/(app)/settings/SettingsClient.tsx','utf8');
const settingsStyles=styleSection('workspace-clarity.css');

assert.match(cookieOptions,/30\*24\*60\*60/,'auth cookies expire after 30 days instead of persisting for 400 days');
assert.match(browser,/persistSession:true/,'browser auth session persistence must be explicit');
assert.match(browser,/autoRefreshToken:true/,'browser auth token refresh must stay enabled');
assert.match(proxy,/pendingCookies\s*=\s*new Map/,'proxy must retain cookie metadata during refresh');
assert.match(proxy,/pendingCookies\.forEach\(\(\{\s*name,\s*value,\s*options\s*\}\)\s*=>\s*target\.cookies\.set\(name,\s*value,\s*options\)\)/,'redirects must preserve refreshed cookie options');
assert.doesNotMatch(proxy,/previousCookies\.forEach\(/,'proxy must not downgrade durable cookies to session cookies');
assert.match(server,/cookieOptions:AUTH_COOKIE_OPTIONS/,'server auth client must share durable cookie options');
assert.doesNotMatch(shell,/CookieConsent/,'essential-only cookies do not require a misleading consent prompt');
assert.equal(fs.existsSync('app/(public)/privacy/CookiePolicy.tsx'),false,'retired CookiePolicy remains deleted');
assert.doesNotMatch(settings,/Review cookie choices|<PolicyAcceptance/,'settings no longer duplicates cookie consent or current-policy signup controls');
assert.match(fs.readFileSync('app/components/public/PublicFooter.tsx','utf8'),/href="\/privacy"/,'footer keeps the privacy/cookie policy accessible');
assert.match(fs.readFileSync('app/components/AuthForm.tsx','utf8'),/acceptTerms:accepted/,'signup records current policy acceptance');
assert.match(settings,/Change password/,'account settings keep the password change action discoverable');
assert.match(settings,/signOut\(\{\s*scope\s*\}\)/,'global sign-out scope is explicitly supported');
assert.match(settings,/Sign out on all devices/,'settings exposes a global session revocation action');
assert.match(settings,/globalSignOutPending/,'global logout requires separate confirmation');
assert.match(settings,/id="security"/,'settings must provide a dedicated security section');
assert.match(settingsStyles,/\.settings-link-grid\s*a\s*\{[\s\S]*?min-height:\s*44px[\s\S]*?display:\s*inline-flex[\s\S]*?align-items:\s*center/i,'settings legal links must keep mobile touch targets');

console.log('session, settings and essential-cookie notice contract OK');
