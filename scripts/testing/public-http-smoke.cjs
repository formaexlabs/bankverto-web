const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..'), output = path.join(root, 'docs/public-ui-audit-2026-10-29');
(async () => {
    const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: 'https://ui-audit.invalid', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'synthetic-placeholder', NEXT_TELEMETRY_DISABLED: '1', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SECRET_KEY: '', NODE_OPTIONS: (process.env.NODE_OPTIONS || '') + ' --require ' + path.join(__dirname, 'offline-fetch.cjs') };
    const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3108'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let logs = '';
    server.stdout.on('data', b => logs += b);
    server.stderr.on('data', b => logs += b);
    const results = [];
    try {
        let ready = false;
        for (let i = 0; i < 60; i++) {
            if (server.exitCode !== null)
                throw Error(logs);
            try {
                await fetch('http://127.0.0.1:3108/login', { signal: AbortSignal.timeout(1000) });
                ready = true;
                break;
            }
            catch {
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        }
        assert(ready, 'Next server did not start');
        for (const route of require('../../tests/visual/routes.cjs').publicRoutes) {
            const response = await fetch('http://127.0.0.1:3108' + route, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
            const html = await response.text();
            const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
            const robots = [...html.matchAll(/<meta name="robots" content="([^"]*)"/g)].map(m => m[1]);
            assert.equal(response.status, route === '/audit-not-found' ? 404 : 200, route + ' HTTP status');
            assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, route + ' SSR h1');
            if (route === '/audit-not-found') {
                assert.equal(title, 'Page not found | Bankverto');
                assert(robots.some(value => value.includes('noindex')));
            }
            if (['/login', '/signup', '/forgot-password', '/reset-password'].includes(route))
                assert(!html.includes('class="footer-callout"'), route + ' marketing footer');
            results.push({ route, status: response.status, title, robots, h1: 1 });
            console.log('PASS', route, response.status);
        }
        fs.mkdirSync(output, { recursive: true });
        fs.writeFileSync(path.join(output, 'public-http-smoke.json'), JSON.stringify({ mode: 'Actual Next production server, placeholder env, external fetch blocked; no browser hydration assertions', results }, null, 2));
    }
    finally {
        server.kill('SIGTERM');
        fs.writeFileSync(path.join(output, 'public-http-server.log'), logs);
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
