// Package a protected, synthetic staging preview. This script only creates local
// files; deployment and access sharing remain separate, explicit operations.
const fs = require('node:fs'), path = require('node:path'), harness = require('./ui-audit-harness.cjs');
const root = path.resolve(__dirname, '../..'), destination = path.resolve(process.env.UI_AUDIT_PACKAGE || 'audit_runs/ui-preview');
const snapshots = require('../../tests/visual/snapshots.cjs');
(async () => {
    fs.mkdirSync(destination, { recursive: true });
    for (const phase of (process.argv.length > 2 ? process.argv.slice(2) : Object.keys(snapshots))) {
        if (!(phase in snapshots))
            throw Error('Unknown phase ' + phase);
        const output = path.join(destination, phase), server = await harness(output, { baseline: snapshots[phase] });
        try {
            let html = await (await fetch(server.url)).text();
            html = html.replace('src="/fixture.js"', `src="/${phase}/fixture.js"`);
            fs.writeFileSync(path.join(output, 'index.html'), html);
            const result = await require('next/dist/compiled/terser').minify(fs.readFileSync(path.join(output, 'fixture.js'), 'utf8'));
            fs.writeFileSync(path.join(output, 'fixture.js'), result.code);
            console.log('Packaged synthetic phase', phase, result.code.length);
        }
        finally {
            await server.close();
        }
    }
    fs.copyFileSync(path.join(root, 'app/fonts/plus-jakarta-sans.woff2'), path.join(destination, 'font.woff2'));
    fs.writeFileSync(path.join(destination, 'matrix.html'), require('./ui-audit-matrix.cjs')());
    const { publicRoutes, signedRoutes } = require('../../tests/visual/routes.cjs');
    fs.writeFileSync(path.join(destination, 'vercel.json'), JSON.stringify({ framework: null, buildCommand: '', installCommand: '', outputDirectory: '.', rewrites: Object.keys(snapshots).flatMap(phase => [...publicRoutes, ...signedRoutes].filter(route => route !== '/').map(route => ({ source: '/' + phase + route, destination: '/' + phase + '/index.html' }))) }));
})().catch(error => { console.error(error); process.exitCode = 1; });
