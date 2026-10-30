const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright'), audit = require('../../tests/visual/dom-audit.cjs'), routes = require('../../tests/visual/routes.cjs'), harness = require('./ui-audit-harness.cjs');
(async () => {
    const snapshots = require('../../tests/visual/snapshots.cjs');
    const phase = process.argv[2] || 'after', dir = path.resolve(process.env.UI_AUDIT_OUTPUT || 'docs/public-ui-audit-2026-10-29', phase);
    fs.mkdirSync(dir, { recursive: true });
    const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath();
    assert(fs.existsSync(executable), 'Chromium must already exist; set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH. This suite never downloads a browser.');
    const h = await harness(path.resolve('/tmp/bankverto-ui-audit-' + phase), { baseline: process.env.UI_AUDIT_BASE || snapshots[phase] });
    const browser = await chromium.launch({ headless: true, executablePath: executable });
    const results = [];
    try {
        for (const width of [...new Set([...routes.widths, ...(process.env.UI_AUDIT_INTERMEDIATE === '1' ? require('../../docs/public-ui-audit-2026-10-29/breakpoint-mapping.json').intermediateWidths : [])])].sort((a, b) => a - b))
            for (const route of [...routes.publicRoutes, ...routes.signedRoutes]) {
                const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' }), errors = [];
                page.on('pageerror', e => errors.push(e.message));
                page.on('console', m => {
                    if (m.type() === 'error')
                        errors.push(m.text());
                });
                await page.clock.setFixedTime(new Date('2026-10-13T12:00:00Z'));
                await page.route('**/*', async (request) => {
                    const url = new URL(request.request().url());
                    if (url.origin !== new URL(h.url).origin)
                        return request.abort();
                    return request.continue();
                });
                await page.goto(h.url + route + (route.startsWith('/ca') ? '?workspaceId=synthetic-practice' : ''));
                await page.locator('h1').first().waitFor();
                await page.evaluate(() => document.fonts.ready);
                await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
                const m = await page.evaluate(audit);
                results.push({ route, ...m, errors });
                await page.screenshot({ path: path.join(dir, (route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')) + '-' + width + '.png'), fullPage: true });
                fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 2));
                if (phase !== 'before') {
                    assert.equal(m.h1, 1, route + ' h1');
                    assert.deepEqual(m.unnamed, [], route + ' accessible names');
                    assert.deepEqual(m.overflow, [], route + ' uncontained overflow');
                    assert(m.scrollWidth <= width, route + ' page overflow');
                    assert.deepEqual(errors, [], route + ' console');
                    assert(!m.fixtureError, m.fixtureError);
                    assert(!m.consoleError, m.consoleError);
                    if (['/login', '/signup', '/forgot-password', '/reset-password'].includes(route)) {
                        assert.equal(m.footerCallouts, 0);
                        assert(m.targets.every(t => Math.min(t.width, t.height) >= 24), route + ' target smaller than 24px');
                        const small = m.targets.filter(t => Math.min(t.width, t.height) < 44);
                        if (small.length)
                            console.warn('44px target advisory', route, width, small);
                    }
                }
                await page.close();
            }
    }
    finally {
        await browser.close();
        await h.close();
    }
    console.log('UI audit: ' + results.length + ' route/viewport combinations recorded.');
})().catch(e => { console.error(e); process.exitCode = 1; });
