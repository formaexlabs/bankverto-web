// Preserve CSS-module isolation in the standalone, test-only real-page fixture.
const path = require('node:path'), { execFileSync } = require('node:child_process'), postcss = require('postcss');
module.exports = function (source) {
    const { baseline, root } = this.getOptions();
    if (baseline)
        source = execFileSync('git', ['show', baseline + ':' + path.relative(root, this.resourcePath).split(path.sep).join('/')], { cwd: root, encoding: 'utf8' });
    const prefix = 'fixture_' + path.basename(this.resourcePath).replace(/\W/g, '_') + '_', names = {};
    const css = postcss.parse(source);
    css.walkRules(rule => { const globals = []; rule.selector = rule.selector.replace(/:global\(([^)]+)\)/g, (_, selector) => '__GLOBAL_' + (globals.push(selector) - 1) + '__').replace(/\.([a-zA-Z_][\w-]*)/g, (_, name) => '.' + (names[name] || (names[name] = prefix + name))).replace(/__GLOBAL_(\d+)__/g, (_, index) => globals[Number(index)]); });
    return `const style=document.createElement('style');style.textContent=${JSON.stringify(css.toString())};document.head.append(style);export default ${JSON.stringify(names)};`;
};
