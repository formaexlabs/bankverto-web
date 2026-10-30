const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { webpack } = require('next/dist/compiled/webpack/webpack');
const root = path.resolve(__dirname, '../..');
module.exports = async function harness(output, { baseline } = {}) {
    const read = file => baseline ? require('node:child_process').execFileSync('git', ['show', baseline + ':' + path.relative(root, file).split(path.sep).join('/')], { cwd: root, encoding: 'utf8' }) : fs.readFileSync(file, 'utf8');
    fs.mkdirSync(output, { recursive: true });
    await new Promise((resolve, reject) => webpack({ mode: 'production', optimization: { minimize: false }, devtool: false, entry: path.join(root, 'tests/fixtures/mobile-ledger.tsx'), output: { path: output, filename: 'fixture.js' }, resolve: { extensions: ['.tsx', '.ts', '.js'], alias: { '@': root }, fallback: { fs: false, path: false } }, module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: { loader: path.join(root, 'scripts/testing/tsx-loader.cjs'), options: { baseline, root } } }] }, plugins: [] }, (err, stats) => err || stats.hasErrors() ? reject(err || Error(stats.toString({ all: false, errors: true }))) : resolve()));
    const css = require('./read-layout-css.cjs')(root, read);
    const server = http.createServer((req, res) => {
        if (req.url === '/fixture.js') {
            res.setHeader('Content-Type', 'application/javascript');
            return res.end(fs.readFileSync(path.join(output, 'fixture.js')));
        }
        if (req.url === '/font.woff2') {
            res.setHeader('Content-Type', 'font/woff2');
            return res.end(fs.readFileSync(path.join(root, 'app/fonts/plus-jakarta-sans.woff2')));
        }
        if (req.url.startsWith('/api/')) {
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(req.url.includes('categories') ? { categories: [{ id: 'synthetic-category', name: 'Synthetic category', kind: 'expense' }] } : { candidates: [], links: [], allocations: [] }));
        }
        res.setHeader('Content-Type', 'text/html');
        res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><style>@font-face{font-family:FixtureJakarta;src:url(/font.woff2)}:root{--font-jakarta:FixtureJakarta}' + css + '</style><body class="has-persistent-nav"><div id="root"></div><script>window.process={env:{NODE_ENV:"production"}};</script><script src="/fixture.js"></script></body></html>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { url: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
};
