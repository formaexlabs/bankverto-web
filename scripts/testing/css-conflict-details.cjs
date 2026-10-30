const fs = require('node:fs'), path = require('node:path');
const directory = path.resolve('docs/public-ui-audit-2026-10-29'), source = JSON.parse(fs.readFileSync(path.join(directory, 'css-before.json'), 'utf8'));
const lines = ['# Potential declaration conflicts by selector family', '', 'These are repeated exact selectors with differing values. Media variants can be intentional; this inventory is not by itself permission to delete a declaration. The separate deleted-rules record identifies the eight source-proven later winners. Computed-style comparisons are still pending.', ''];
let groups = 0;
for (const [family, rules] of Object.entries(source.families)) {
    lines.push('## .' + family, '');
    const properties = new Map();
    for (const rule of rules)
        for (const declaration of rule.declarations) {
            const key = rule.selector + '\0' + declaration.property;
            const entries = properties.get(key) || [];
            entries.push({ selector: rule.selector, ...declaration, file: rule.file, conditions: rule.conditions });
            properties.set(key, entries);
        }
    for (const entries of properties.values()) {
        if (new Set(entries.map(entry => entry.value + (entry.important ? ' !important' : ''))).size < 2)
            continue;
        groups++;
        lines.push('### `' + entries[0].selector + '` — ' + entries[0].property, '', '| Value | Location | Conditions |', '| --- | --- | --- |');
        for (const entry of entries)
            lines.push('| `' + entry.value.replaceAll('|', '\\|') + (entry.important ? ' !important' : '') + '` | `' + entry.file + ':' + entry.line + '` | ' + (entry.conditions.join('; ') || 'all widths').replaceAll('|', '\\|') + ' |');
        lines.push('');
    }
}
fs.writeFileSync(path.join(directory, 'css-conflict-details.md'), lines.join('\n'));
console.log('Recorded potential selector/property conflicts:', groups);
