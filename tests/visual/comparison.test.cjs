const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), sharp = require('sharp');
test('visual comparator accepts equality and rejects pixel or computed-style drift', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bankverto-visual-comparison-'));
    const rows = styleSamples => [{ route: '/', width: 320, styleSamples }];
    const image = async (phase, color) => sharp({ create: { width: 10, height: 10, channels: 4, background: color } }).png().toFile(path.join(directory, phase, 'home-320.png'));
    const run = () => spawnSync(process.execPath, ['scripts/testing/compare-ui-audit.cjs', 'functional', 'layers'], { env: { ...process.env, UI_AUDIT_OUTPUT: directory }, encoding: 'utf8', timeout: 15000 });
    try {
        for (const phase of ['functional', 'layers']) {
            fs.mkdirSync(path.join(directory, phase));
            fs.writeFileSync(path.join(directory, phase, 'results.json'), JSON.stringify(rows([])));
            await image(phase, 'white');
        }
        assert.equal(run().status, 0);
        await image('layers', 'black');
        let result = run();
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Layer-only comparison requires exact computed styles/);
        await image('layers', 'white');
        fs.writeFileSync(path.join(directory, 'layers/results.json'), JSON.stringify(rows([{ padding: '1px' }])));
        result = run();
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Layer-only comparison requires exact computed styles/);
    }
    finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
