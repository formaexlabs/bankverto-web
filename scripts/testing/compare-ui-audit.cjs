const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), sharp = require('sharp');
(async () => { const [before = 'functional', after = 'layers'] = process.argv.slice(2), base = path.resolve(process.env.UI_AUDIT_OUTPUT || 'docs/public-ui-audit-2026-10-29'); const read = phase => JSON.parse(fs.readFileSync(path.join(base, phase, 'results.json'), 'utf8')); const left = read(before), right = read(after); assert.equal(left.length, right.length, 'same comparison matrix'); const results = []; for (const old of left) {
    const next = right.find(row => row.route === old.route && row.width === old.width);
    assert(next, 'matching route and width');
    const stylesEqual = JSON.stringify(old.styleSamples) === JSON.stringify(next.styleSamples);
    const file = (old.route === '/' ? 'home' : old.route.slice(1).replaceAll('/', '-')) + '-' + old.width + '.png';
    const decode = phase => sharp(path.join(base, phase, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const [a, b] = await Promise.all([decode(before), decode(after)]);
    let ratio = 1;
    if (a.info.width === b.info.width && a.info.height === b.info.height) {
        let changed = 0;
        for (let pixel = 0; pixel < a.data.length; pixel += 4) {
            if ([0, 1, 2, 3].some(channel => Math.abs(a.data[pixel + channel] - b.data[pixel + channel]) > 8))
                changed++;
        }
        ratio = changed / (a.info.width * a.info.height);
    }
    results.push({ route: old.route, width: old.width, stylesEqual, pixelDifferenceRatio: ratio });
} fs.writeFileSync(path.join(base, 'comparison-' + before + '-' + after + '.json'), JSON.stringify({ tolerance: 0.001, channelThreshold: 8, results }, null, 2)); assert(results.every(row => row.stylesEqual && row.pixelDifferenceRatio <= 0.001), 'Layer-only comparison requires exact computed styles and <=0.1% pixel difference'); console.log('PASS layer comparison:', results.length, 'route/viewport combinations'); })().catch(error => { console.error(error); process.exitCode = 1; });
