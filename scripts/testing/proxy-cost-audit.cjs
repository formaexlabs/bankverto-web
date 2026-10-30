// Offline proxy microbenchmark. The auth transport delay is injected, not a
// measurement of Supabase or real sessions. No credentials/network are used.
const fs = require('node:fs'), Module = require('node:module'), ts = require('typescript'), { performance } = require('node:perf_hooks'), { NextRequest } = require('next/server');
function compile(file, mocks = {}) { const mod = new Module(file, module); mod.paths = module.paths; const original = mod.require.bind(mod); mod.require = name => mocks[name] || original(name); mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file); return mod.exports; }
let session = false, lookups = 0, transports = 0;
const provider = { createServerClient: () => ({ auth: { getUser: async () => {
                lookups++;
                if (session) {
                    transports++;
                    await new Promise(resolve => setTimeout(resolve, 8));
                }
                return { data: { user: session ? { id: 'synthetic' } : null } };
            } } }) };
const proxy = compile('proxy.ts', {
    '@/lib/security-policy': compile('lib/security-policy.ts'),
    '@/lib/navigation': compile('lib/navigation.ts'),
    '@/lib/machine-routes': compile('lib/machine-routes.ts'),
    '@/lib/supabase/cookie-options': { AUTH_COOKIE_OPTIONS: {} },
    '@/lib/supabase/service-fetch': { serviceFetch: () => { throw Error('Unexpected network'); } },
    '@supabase/ssr': provider,
}).proxy;
(async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://ui-audit.invalid';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-placeholder';
    const result = [];
    for (const route of ['/', '/pricing', '/terms'])
        for (const withCookie of [false, true]) {
            const times = [];
            session = withCookie;
            lookups = 0;
            transports = 0;
            let cache;
            for (let i = 0; i < 25; i++) {
                const request = new NextRequest('https://bankverto.invalid' + route, { headers: withCookie ? { cookie: 'audit-session=synthetic' } : {} });
                const start = performance.now();
                const response = await proxy(request);
                times.push(performance.now() - start);
                cache = response.headers.get('Cache-Control');
            }
            times.sort((a, b) => a - b);
            result.push({ route, syntheticSessionCookie: withCookie, samples: times.length, authMethodCalls: lookups, simulatedTransportCalls: transports, injectedTransportDelayMs: withCookie ? 8 : 0, p50Ms: Number(times[12].toFixed(3)), p95Ms: Number(times[23].toFixed(3)), cacheControl: cache });
        }
    fs.writeFileSync('docs/public-ui-audit-2026-10-29/proxy-cost.json', JSON.stringify({ mode: 'offline injected auth provider, not live latency', results: result }, null, 2));
    console.log(JSON.stringify(result));
})().catch(e => { console.error(e); process.exitCode = 1; });
