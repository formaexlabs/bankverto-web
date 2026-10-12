import fs from 'node:fs';
import assert from 'node:assert/strict';

const proxy=fs.readFileSync('proxy.ts','utf8');
const browser=fs.readFileSync('lib/supabase/browser.ts','utf8');
const server=fs.readFileSync('lib/supabase/server.ts','utf8');
const cookieOptions=fs.readFileSync('lib/supabase/cookie-options.ts','utf8');
const shell=fs.readFileSync('app/components/PersistentShell.tsx','utf8');
const consent=fs.readFileSync('app/components/CookieConsent.tsx','utf8');
const settings=fs.readFileSync('app/settings/SettingsClient.tsx','utf8');
const settingsStyles=fs.readFileSync('app/styles/workspace-clarity.css','utf8');

assert.match(cookieOptions,/30\*24\*60\*60/,'auth cookies expire after 30 days instead of persisting for 400 days');
assert.match(browser,/persistSession:true/,'browser auth session persistence must be explicit');
assert.match(browser,/autoRefreshToken:true/,'browser auth token refresh must stay enabled');
assert.match(proxy,/pendingCookies=new Map/,'proxy must retain cookie metadata during refresh');
assert.match(proxy,/pendingCookies\.forEach\(\(\{name,value,options\}\)=>target\.cookies\.set\(name,value,options\)\)/,'redirects must preserve refreshed cookie options');
assert.doesNotMatch(proxy,/previousCookies\.forEach\(cookie=>response\.cookies\.set\(cookie\)\)/,'proxy must not downgrade durable cookies to session cookies');
assert.match(server,/cookieOptions:AUTH_COOKIE_OPTIONS/,'server auth client must share durable cookie options');
assert.match(shell,/CookieConsent/,'cookie prompt must be mounted site-wide');
assert.match(consent,/Accept cookies/,'cookie prompt must offer acceptance');
assert.match(consent,/Essential only/,'cookie prompt must preserve an essential-only choice');
assert.doesNotMatch(settings,/Review cookie choices|<PolicyAcceptance/,'settings no longer duplicates cookie consent or current-policy signup controls');
assert.match(fs.readFileSync('app/components/Footer.tsx','utf8'),/Cookie choices/,'footer retains accessible cookie preferences');
assert.match(fs.readFileSync('app/components/AuthForm.tsx','utf8'),/acceptTerms:accepted/,'signup records current policy acceptance');
assert.match(settings,/Change password/,'account settings keep the password change action discoverable');
assert.match(settings,/signOut\(\{scope\}\)/,'global sign-out scope is explicitly supported');
assert.match(settings,/Sign out on all devices/,'settings exposes a global session revocation action');
assert.match(settings,/globalSignOutPending/,'global logout requires separate confirmation');
assert.match(settings,/id="security"/,'settings must provide a dedicated security section');
assert.match(settingsStyles,/\.settings-link-grid a\{[^}]*min-height:44px[^}]*display:inline-flex[^}]*align-items:center/i,'settings legal links must keep mobile touch targets');

console.log('session, settings and cookie consent contract OK');
