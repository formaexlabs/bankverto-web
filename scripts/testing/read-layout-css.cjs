const path = require('node:path');
module.exports = function readLayoutCss(root, read) {
    function expand(file) { return read(file).replace(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*(?:layer\(([^)]+)\))?\s*;/g, (_, href, layer) => { const css = expand(path.resolve(path.dirname(file), href)); return layer ? '@layer ' + layer + '{\n' + css + '\n}' : css; }); }
    return [...read(path.join(root, 'app/layout.tsx')).matchAll(/import ["'](\.\/[^"']+\.css)["']/g)].map(m => expand(path.join(root, 'app', m[1]))).join('\n');
};
