const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { webpack } = require('next/dist/compiled/webpack/webpack');
const root = path.resolve(__dirname, '../..');
module.exports = async function harness(output, { baseline, port = 0 } = {}) {
    const read = file => baseline ? require('node:child_process').execFileSync('git', ['show', baseline + ':' + path.relative(root, file).split(path.sep).join('/')], { cwd: root, encoding: 'utf8' }) : fs.readFileSync(file, 'utf8');
    const fixture = path.join(root, 'tests/visual/fixtures');
    fs.mkdirSync(output, { recursive: true });
    await new Promise((resolve, reject) => webpack({ mode: 'production', optimization: { minimize: false }, devtool: false, entry: path.join(fixture, 'app.tsx'), output: { path: output, filename: 'fixture.js' }, resolve: { extensions: ['.tsx', '.ts', '.js'], alias: { '@': root, 'next/navigation': path.join(fixture, 'navigation.ts'), 'next/headers': path.join(fixture, 'headers.ts'), 'next/link': path.join(fixture, 'link.tsx'), [path.join(root, 'lib/supabase/server')]: path.join(fixture, 'supabase.ts'), [path.join(root, 'lib/supabase/browser')]: path.join(fixture, 'supabase.ts'), [path.join(root, 'lib/supabase/public-catalog')]: path.join(fixture, 'supabase.ts') }, fallback: { fs: false, path: false } }, module: { rules: [{ test: /\.module\.css$/, use: { loader: path.join(root, 'scripts/testing/ui-audit-css-loader.cjs'), options: { baseline, root } } }, { test: /\.tsx?$/, exclude: /node_modules/, use: { loader: path.join(root, 'scripts/testing/tsx-loader.cjs'), options: { baseline, root } } }, { test: /\.(png|jpg|jpeg|webp|svg)$/, type: 'asset/resource' }] }, plugins: [new webpack.DefinePlugin({ 'process.env.NEXT_PUBLIC_SUPABASE_URL': JSON.stringify('https://ui-audit.invalid'), 'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('synthetic-placeholder') })] }, (err, stats) => err || stats.hasErrors() ? reject(err || Error(stats.toString({ all: false, errors: true }))) : resolve()));
    const css = require('./read-layout-css.cjs')(root, read);
    const server = http.createServer((req, res) => {
        const pathname = new URL(req.url, 'http://localhost').pathname;
        if (pathname === '/matrix.html') {
            res.setHeader('Content-Type', 'text/html');
            return res.end(require('./ui-audit-matrix.cjs')());
        }
        if (pathname === '/fixture.js') {
            res.setHeader('Content-Type', 'application/javascript');
            return res.end(fs.readFileSync(path.join(output, 'fixture.js')));
        }
        if (pathname === '/font.woff2') {
            res.setHeader('Content-Type', 'font/woff2');
            return res.end(fs.readFileSync(path.join(root, 'app/fonts/plus-jakarta-sans.woff2')));
        }
        const asset = path.resolve(root, 'public', '.' + pathname);
        if (asset.startsWith(path.join(root, 'public') + path.sep) && fs.existsSync(asset) && fs.statSync(asset).isFile())
            return res.end(fs.readFileSync(asset));
        res.statusCode = pathname === '/audit-not-found' ? 404 : 200;
        res.setHeader('Content-Type', 'text/html');
        res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Synthetic UI audit</title><style>@font-face{font-family:FixtureJakarta;src:url(/font.woff2)}:root{--font-jakarta:FixtureJakarta}' + css + '</style><body><div id="root"></div><script>window.process={env:{NODE_ENV:"production"}};</script><script src="/fixture.js"></script></body></html>');
    });
    await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
    return { url: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
};
if (require.main === module)
    module.exports(path.resolve('/tmp/bankverto-ui-audit'), { port: Number(process.env.UI_AUDIT_PORT || 3100), baseline: process.env.UI_AUDIT_BASE }).then(h => console.log(h.url)).catch(e => { console.error(e); process.exitCode = 1; });
