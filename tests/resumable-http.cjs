const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const mod = new Module('lib/resumable-http.ts', module);
mod._compile(ts.transpileModule(fs.readFileSync('lib/resumable-http.ts', 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText, 'lib/resumable-http.ts');
const {resumableHttpStack} = mod.exports;

const originalSet = global.setTimeout, originalClear = global.clearTimeout;
let now = 0, serial = 0;
const timers = new Map();
global.setTimeout = (callback, delay) => {
  const id = ++serial;
  timers.set(id, {callback, at: now + delay});
  return id;
};
global.clearTimeout = id => timers.delete(id);
function advance(ms) {
  now += ms;
  for (const [id, item] of [...timers]) {
    if (item.at <= now && timers.delete(id)) item.callback();
  }
}

function fixture() {
  let complete, fail, progress;
  const state = {aborts: 0, sent: 0};
  const response = {getStatus: () => 204};
  const request = {
    send: () => {state.sent++; return new Promise((resolve, reject) => {complete = resolve; fail = reject;});},
    abort: async () => {state.aborts++;},
    setProgressHandler: handler => {progress = handler;},
  };
  const stack = resumableHttpStack({getName: () => 'fixture', createRequest: () => request}, 120_000);
  const bounded = stack.createRequest('PATCH', 'https://storage.invalid/resume');
  const observed = [];
  bounded.setProgressHandler(value => observed.push(value));
  return {bounded, state, response, observed, complete: () => complete(response), fail: error => fail(error), progress: value => progress(value)};
}

(async () => {
  let f = fixture();
  let promise = f.bounded.send('fixture');
  await Promise.resolve();
  const timedOut = assert.rejects(promise, /timed out/);
  advance(120_000);
  await timedOut;
  assert.equal(f.state.aborts, 1);
  assert.equal(timers.size, 0);
  f.complete(); // Late success cannot turn a timed-out transfer into completion.

  f = fixture(); promise = f.bounded.send('fixture'); await Promise.resolve();
  for (let i = 0; i < 4; i++) {advance(90_000); f.progress(i + 1);}
  assert.equal(f.state.aborts, 0, 'slow uploads remain alive while bytes progress');
  f.complete(); assert.equal(await promise, f.response);
  assert.deepEqual(f.observed, [1, 2, 3, 4]);
  assert.equal(timers.size, 0);

  f = fixture(); promise = f.bounded.send('fixture'); await Promise.resolve();
  const networkFailure = assert.rejects(promise, /network/);
  f.fail(new Error('network')); await networkFailure;
  assert.equal(timers.size, 0);

  f = fixture(); promise = f.bounded.send('fixture'); await Promise.resolve();
  const cancelled = assert.rejects(promise, error => error.name === 'AbortError');
  await f.bounded.abort(); await cancelled;
  assert.equal(f.state.aborts, 1); assert.equal(timers.size, 0);

  const batch = Array.from({length: 30}, fixture);
  const transfers = batch.map(item => item.bounded.send('fixture'));
  await Promise.resolve();
  batch.forEach(item => item.complete());
  assert.equal((await Promise.all(transfers)).length, 30);
  assert.equal(timers.size, 0, 'concurrent transfer timers are all released');
  assert(batch.every(item => item.state.sent === 1 && item.state.aborts === 0));
  console.log('PASS resumable transfer timeout, progress renewal, late completion, cancellation and 30 independent transfers');
})().catch(error => {console.error(error); process.exitCode = 1;}).finally(() => {
  global.setTimeout = originalSet; global.clearTimeout = originalClear;
});
