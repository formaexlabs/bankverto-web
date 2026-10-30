// Explicit width-token migration. Run only on a branch, then review the emitted
// mapping and test every listed intermediate width before merging.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), postcss = require('postcss');
const root = path.resolve(__dirname, '../..');
process.chdir(root);
const tokens = [480, 660, 920, 1180];
const nearest = value => tokens.reduce((best, current) => Math.abs(current - value) < Math.abs(best - value) ? current : best, tokens[0]);
const files = ['app/globals.css', ...execFileSync('rg', ['--files', 'app/styles', 'app/components', '-g', '*.css'], { encoding: 'utf8' }).trim().split('\n')];
const maximums = new Set();
for (const file of files)
    postcss.parse(fs.readFileSync(file, 'utf8')).walkAtRules('media', rule => {
        for (const m of rule.params.matchAll(/max-width\s*:\s*(\d+)px/g))
            maximums.add(Number(m[1]));
    });
const changes = [];
for (const file of files) {
    const ast = postcss.parse(fs.readFileSync(file, 'utf8'));
    let changed = false;
    ast.walkAtRules('media', rule => {
        const before = rule.params, thresholds = [];
        rule.params = rule.params.replace(/\b(min|max)-width\s*:\s*(\d+)px/g, (_, kind, digits) => {
            const value = Number(digits);
            const next = kind === 'min' && maximums.has(value - 1) ? nearest(value - 1) + 1 : nearest(value);
            if (value !== next)
                thresholds.push({ kind, before: value, after: next, between: Math.floor((value + next) / 2) });
            return kind + '-width:' + next + 'px';
        });
        if (before.replace(/\s/g, '') !== rule.params.replace(/\s/g, '')) {
            changed = true;
            const selectors = [];
            rule.walkRules(r => selectors.push({ selector: r.selector, line: r.source.start.line }));
            changes.push({ file, line: rule.source.start.line, before, after: rule.params, thresholds, selectors });
        }
    });
    if (changed)
        fs.writeFileSync(file, ast.toString());
}
const nav = 'app/components/AppNav.tsx';
let source = fs.readFileSync(nav, 'utf8');
if (source.includes('(max-width:1023px)')) {
    source = source.replace('(max-width:1023px)', '(max-width:920px)');
    fs.writeFileSync(nav, source);
    changes.push({ file: nav, before: '(max-width:1023px)', after: '(max-width:920px)', thresholds: [{ kind: 'max', before: 1023, after: 920, between: 971 }], selectors: [], purpose: 'Keep navigation keyboard/resize behavior aligned with its CSS' });
}
const directory = 'docs/public-ui-audit-2026-10-29';
const widths = [...new Set(changes.flatMap(c => c.thresholds.map(t => t.between)))].sort((a, b) => a - b);
fs.writeFileSync(directory + '/breakpoint-mapping.json', JSON.stringify({ tokens, intermediateWidths: widths, verification: 'PENDING Chromium comparisons; do not merge on source checks alone', changes }, null, 2));
const rows = new Map();
for (const c of changes)
    for (const t of c.thresholds) {
        const key = t.kind + ' ' + t.before + ' → ' + t.after;
        const record = rows.get(key) || { ...t, files: new Set(), rules: 0 };
        record.files.add(c.file);
        record.rules++;
        rows.set(key, record);
    }
fs.writeFileSync(directory + '/breakpoint-mapping.md', ['# Width token migration', '', 'Canonical maximum widths: 480 / 660 / 920 / 1180px. Minimum widths that complement a maximum retain the +1px boundary. Height and motion queries are unchanged.', '', '**Visual acceptance is pending.** `breakpoint-mapping.json` lists every changed media group and every enclosed selector with its source line.', '', '| Query | Before | After | Intermediate test width | Media groups |', '| --- | --- | --- | --- | --- |', ...[...rows.values()].map(r => '| ' + r.kind + ' | ' + r.before + ' | ' + r.after + ' | ' + r.between + ' | ' + r.rules + ' |'), '', 'All affected rules must be compared at the intermediate widths before this branch is merged.', ''].join('\n'));
console.log(JSON.stringify({ mediaGroups: changes.length, selectors: changes.reduce((n, c) => n + c.selectors.length, 0), tokens, intermediateWidths: widths }));
