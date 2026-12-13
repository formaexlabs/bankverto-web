import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';

const require = createRequire(import.meta.url);
const plugin = require.resolve('@next/eslint-plugin-next');
const pluginRequire = createRequire(plugin);
const adapter = pluginRequire('fast-glob');
const {getRootDirs} = require(join(dirname(plugin), 'utils/get-root-dirs.js'));

test('Next uses the directory adapter and remains its sole dependency consumer', () => {
  assert.equal(pluginRequire('fast-glob/package.json').name, '@bankverto/next-eslint-glob');
  const consumers = [];
  const scan = (directory) => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (entry.name.endsWith('.js') && /require\(["']fast-glob["']\)/.test(readFileSync(path, 'utf8'))) consumers.push(path);
    }
  };
  scan(dirname(plugin));
  assert.deepEqual(consumers, [join(dirname(plugin), 'utils/get-root-dirs.js')]);
  assert.throws(() => adapter.globSync('*', {onlyFiles: true}), /Unexpected Next.js ESLint/);
  assert.throws(() => adapter.globSync('{web*,ca}/**', {onlyDirectories: true}), /requires review/);
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)));
  assert.equal(lock.packages['node_modules/@next/eslint-plugin-next'].version, '16.4.6');
  assert.deepEqual(Object.entries(lock.packages)
    .filter(([, item]) => ['dependencies', 'optionalDependencies', 'peerDependencies']
      .some((field) => item[field]?.['fast-glob']))
    .map(([path]) => path), ['node_modules/@next/eslint-plugin-next']);
  assert.ok(!Object.entries(lock.packages).some(([path, item]) =>
    /node_modules\/(braces|micromatch)$/.test(path) ||
    (path.endsWith('node_modules/fast-glob') && !item.link)));
});

test('Next root resolution preserves default, literal and monorepo directory scopes', () => {
  const root = mkdtempSync(join(tmpdir(), 'bankverto-eslint-'));
  try {
    for (const path of ['web', 'web/nested', 'ca', '.hidden']) mkdirSync(join(root, path), {recursive: true});
    const norm = (value) => value.replace(/\\/g, '/');
    assert.deepEqual(getRootDirs({cwd: root, settings: {}}).map(norm), [norm(root)]);
    const dirs = (rootDir) => getRootDirs({cwd: root, settings: {next: {rootDir}}}).map(norm).sort();
    assert.deepEqual(dirs(join(root, 'web')), [norm(join(root, 'web'))]);
    assert.deepEqual(dirs(join(root, '*')), ['ca', 'web'].map((name) => norm(join(root, name))));
    assert.deepEqual(dirs(join(root, '{web,ca}')), ['ca', 'web'].map((name) => norm(join(root, name))));
    assert.deepEqual(dirs([join(root, 'web'), join(root, 'ca')]), ['ca', 'web'].map((name) => norm(join(root, name))));
    assert.deepEqual(dirs(join(root, '**')), ['ca', 'web', 'web/nested'].map((name) => norm(join(root, name))));
    assert.deepEqual(dirs(join(root, 'web', '**')), [norm(join(root, 'web/nested'))]);
    assert.deepEqual(dirs(join(root, '*', '**')), ['ca', 'web', 'web/nested'].map((name) => norm(join(root, name))));
    assert.deepEqual(dirs(join(root, '{web,ca}', '**')), [norm(join(root, 'web/nested'))]);
    assert.deepEqual(dirs('!' + join(root, 'web')), []);
    assert.deepEqual(dirs(join(root, 'missing-*')), []);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});

test('deep brace input cannot exhaust the glob helper call stack', () => {
  const result = spawnSync(process.execPath, ['--max-old-space-size=64', '-e', `
    const assert = require('node:assert/strict');
    const adapter = require(${JSON.stringify(pluginRequire.resolve('fast-glob'))});
    assert.throws(() => adapter.globSync('{'.repeat(9000) + 'a' + '}'.repeat(9000), {onlyDirectories: true}),
      {name: 'TypeError', message: /exceeds 4096 characters/});
  `], {cwd: resolve(dirname(plugin)), timeout: 5000, encoding: 'utf8'});
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
});

test('Next core web vitals lint rules remain enabled', async () => {
  const {ESLint} = require('eslint');
  const eslint = new ESLint();
  const [result] = await eslint.lintText(
    'export default function Page() { return <img src="/sample.png" alt="Sample" />; }',
    {filePath: join(process.cwd(), 'app/lint-toolchain-fixture/page.tsx')},
  );
  assert.ok(result.messages.some((message) => message.ruleId === '@next/next/no-img-element'));
});
