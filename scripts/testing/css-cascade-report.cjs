const fs = require('node:fs'), path = require('node:path'), postcss = require('postcss');
const phase = process.argv[2] || 'before';
const root = path.resolve(__dirname, '../..'), families = ['btn', 'card', 'auth-', 'identity-ledger', 'mobile-card-table', 'app-nav-', 'section-head', 'table-wrap'];
const layout = fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8');
const files = [];
const visit = file => {
    if (files.includes(file))
        return;
    files.push(file);
    const css = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of css.matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]/g))
        visit(path.relative(root, path.resolve(root, path.dirname(file), m[1])));
};
for (const m of layout.matchAll(/import ["'](\.\/[^"']+\.css)["']/g))
    visit('app/' + m[1].slice(2));
const rules = [], breakpoints = {}, important = [];
for (const file of files) {
    const ast = postcss.parse(fs.readFileSync(path.join(root, file), 'utf8'), { from: file });
    ast.walkAtRules('media', r => {
        for (const m of r.params.matchAll(/(?:min|max)-width\s*:\s*(\d+)px/g)) {
            (breakpoints[m[1]] ??= []).push({ file, line: r.source.start.line, condition: r.params });
        }
    });
    ast.walkRules(rule => {
        const matched = families.filter(f => rule.selector.includes('.' + f));
        if (!matched.length)
            return;
        let conditions = [];
        for (let p = rule.parent; p && p.type !== 'root'; p = p.parent)
            if (p.type === 'atrule')
                conditions.unshift('@' + p.name + ' ' + p.params);
        const declarations = [];
        rule.walkDecls(d => {
            declarations.push({ property: d.prop, value: d.value, important: !!d.important, line: d.source.start.line });
            if (d.important)
                important.push({ file, line: d.source.start.line, selector: rule.selector, property: d.prop, value: d.value });
        });
        rules.push({ file, line: rule.source.start.line, selector: rule.selector, families: matched, conditions, declarations });
    });
}
const report = { files, families: Object.fromEntries(families.map(f => [f, rules.filter(r => r.families.includes(f))])), breakpoints, important, importantCount: important.length, totalImportant: files.reduce((n, f) => n + (fs.readFileSync(path.join(root, f), 'utf8').match(/!important/g) || []).length, 0) };
const dir = path.join(root, 'docs/public-ui-audit-2026-10-29');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'css-' + phase + '.json'), JSON.stringify(report, null, 2));
const lines = ['# CSS conflict inventory (before changes)', '', 'The JSON companion lists every selector, declaration, source line and enclosing condition.', '', '| Family | Files | Rule count |', '| --- | --- | --- |', ...families.map(f => '| `.' + f + '` | ' + [...new Set(report.families[f].map(r => r.file))].map(p => '`' + p + '`').join(', ') + ' | ' + report.families[f].length + ' |'), '', 'Total !important declarations: ' + report.totalImportant + '.', '', '## Existing width conditions', '', ...Object.entries(breakpoints).map(([v, rs]) => '- ' + v + 'px: ' + rs.length + ' rules; ' + [...new Set(rs.map(r => r.file))].join(', ')), ''];
fs.writeFileSync(path.join(dir, 'css-conflicts-' + phase + '.md'), lines.join('\n'));
console.log(JSON.stringify({ files: files.length, totalImportant: report.totalImportant, widthValues: Object.keys(breakpoints) }));
