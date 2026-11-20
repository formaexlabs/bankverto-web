import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {posix} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const target = 'docs/engineering/file-index.md';
const root = fileURLToPath(new URL('..', import.meta.url));
const sections = [
  ['Project and tooling', /^(?:[^/]+$|(?:config|scripts|tools|\.github)\/)/, 2],
  ['Server routes', /^app\/api\//, 3],
  ['Presentation and design system', /^app\/(?:components|styles|fonts)\//, 3],
  ['Pages and shared application entry points', /^app\//, 2],
  ['Domain and service modules', /^lib\//, 2],
  ['Production database and migration history', /^(?:database|supabase)\//, 3],
  ['Public brand assets', /^public\//, 1],
  ['Tests and fixtures', /^tests\//, 2],
  ['Engineering guides and project records', /^docs\//, 3],
  ['Other tracked files', /./, 2],
];

const libraryTopics = [
  ['Billing, payments, and product pricing', /^(?:billing-|razorpay|public-plan|upgrade-routing)/],
  ['Statement ingestion and processing', /^(?:delete-statement|enrichment-progress|extraction-evidence|format-|gemma-|processing-|resumable-http|statement-|upload-|visible-polling)/],
  ['Ledger, CA, and planning', /^(?:accounting|balance-deltas|ca-|currenc|debt-planning|decimal-format|display-date|india|personal-workspace|rule-preview|transaction-)/],
  ['Exports', /^(?:excel|exports?)/],
  ['Access, requests, and policy', /^(?:audit|legal-|machine-routes|navigation|request-|retired-feature|security-policy|workflow-context|workspace-routes)/],
  ['Email, support, assistant, and public content', /^(?:assistant-reply|browser-clock|contact|public-product|seo|support-|transactional-mail)/],
];

function directoryLabel(path, depth) {
  const directory = posix.dirname(path);
  const name = posix.basename(path);
  if (directory === 'lib') return libraryTopics.find(([, rule]) => rule.test(name))?.[0] ?? 'Shared library';
  if (directory === 'tests') {
    if (/browser|viewport/.test(name)) return 'Browser and responsive QA';
    if (/\.test\./.test(name)) return 'Toolchain and source integrity';
    return 'Application contracts and regressions';
  }
  return directory === '.' ? 'Repository root' : directory.split('/').slice(0, depth).join('/');
}

function relativeLink(path) {
  return posix.relative(posix.dirname(target), path).split('/')
    .map(segment => encodeURIComponent(segment).replace(/[()]/g, char => char === '(' ? '%28' : '%29'))
    .join('/');
}

export function renderRepositoryIndex(tracked) {
  const paths = [...new Set([...tracked, target])].sort();
  const groups = sections.map(([title, rule, depth]) => ({title, rule, depth, files: new Map()}));
  for (const path of paths) {
    const group = groups.find(({rule}) => rule.test(path));
    const key = directoryLabel(path, group.depth);
    const files = group.files.get(key) ?? [];
    files.push(path);
    group.files.set(key, files);
  }

  const out = [
    '# Bankverto file index',
    '',
    '[Repository guide](../../README.md) · [Documentation](../README.md)',
    '',
    `This index lists all ${paths.length} tracked files by their role. Regenerate it with \`node scripts/repository-index.mjs\` after staging file additions, moves, or removals.`,
    '',
  ];
  for (const {title, files} of groups) {
    if (!files.size) continue;
    out.push(`## ${title}`, '');
    for (const [directory, entries] of files) {
      out.push('<details>', `<summary>${directory} (${entries.length})</summary>`, '');
      for (const path of entries) out.push(`- [\`${path}\`](${relativeLink(path)})`);
      out.push('', '</details>', '');
    }
  }
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--check')) {
    throw new Error('Usage: node scripts/repository-index.mjs [--check]');
  }
  const tracked = execFileSync('git', ['ls-files', '-z'], {cwd: root, encoding: 'utf8'}).split('\0').filter(Boolean);
  const output = renderRepositoryIndex(tracked);
  const destination = new URL(`../${target}`, import.meta.url);
  if (args[0] === '--check') {
    if (readFileSync(destination, 'utf8') !== output) {
      console.error('File index is out of date. Run node scripts/repository-index.mjs.');
      process.exitCode = 1;
    }
  } else {
    writeFileSync(destination, output);
  }
}
