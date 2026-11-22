import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { createStatementWorkersAi, parseGemmaRows, verifyStatementLedger } from '../lib/processing/workers-ai.mjs';

const environment = {
  BANKVERTO_GEMMA_ACCOUNT_ID: 'a'.repeat(32),
  BANKVERTO_GEMMA_API_TOKEN: 'synthetic-vision-token',
  BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32),
  BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN: 'synthetic-description-token',
};

const image = Buffer.from([255, 216, 255, 217]);
const row = { direction: 'credit', minimizedNarration: 'UPI CREDIT' };
const result = (value, finish_reason = 'stop') => Response.json({
  success: true, result: { choices: [{ finish_reason, message: { content: JSON.stringify(value) } }] },
});

test('requires distinct accounts and tokens before making requests', () => {
  assert.throws(() => createStatementWorkersAi({}), { message: 'provider_setup_pending' });
  assert.throws(() => createStatementWorkersAi({
    ...environment, BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID: 'A'.repeat(32),
  }), { message: 'provider_accounts_must_be_distinct' });
  assert.throws(() => createStatementWorkersAi({
    ...environment, BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN: environment.BANKVERTO_GEMMA_API_TOKEN,
  }), { message: 'provider_accounts_must_be_distinct' });
});

test('routes page images and minimized narration to their own accounts', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.store, false);
    if (url.endsWith('/@cf/google/gemma-4-26b-a4b-it')) {
      assert.ok(url.includes(`/accounts/${environment.BANKVERTO_GEMMA_ACCOUNT_ID}/`));
      assert.equal(init.headers.Authorization, 'Bearer synthetic-vision-token');
      assert.match(body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,/);
      return result([['2026-11-01', 'CREDIT', '2.20', '1002.20'], ['2026-11-02', 'GROCERY', '0.10 DR', '1002.10']]);
    }
    assert.ok(url.endsWith('/@cf/qwen/qwen3.8-27b'));
    assert.ok(url.includes(`/accounts/${environment.BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID}/`));
    assert.equal(init.headers.Authorization, 'Bearer synthetic-description-token');
    assert.deepEqual(JSON.parse(body.messages[1].content), [{ index: 0, direction: 'credit', narration: 'UPI CREDIT' }]);
    assert.ok(body.messages.every(message => typeof message.content === 'string'));
    return result([[0, 'upi_in']]);
  });
  const client = createStatementWorkersAi(environment);
  const extraction = await client.extractPage(image);
  assert.deepEqual(extraction.checks.forward, { checked: 1, mismatches: 0 });
  assert.deepEqual(await client.suggestDescriptionCues([{ ...row, amount: '200.00', account: 'test' }]), [
    { index: 0, cue: 'upi_in' },
  ]);
  assert.equal(fetch.mock.callCount(), 2);
});

test('rejects truncated extraction without retrying or switching accounts', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => result([], 'length'));
  await assert.rejects(createStatementWorkersAi(environment).extractPage(image), { message: 'output_truncated' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('rejects descriptions that contradict direction or repeat a row', async context => {
  const responses = [[[0, 'upi_out']], [[0, 'upi_in'], [0, 'upi_in']]];
  context.mock.method(globalThis, 'fetch', async () => result(responses.shift()));
  const client = createStatementWorkersAi(environment);
  await assert.rejects(client.suggestDescriptionCues([row]), { message: 'invalid_output' });
  await assert.rejects(client.suggestDescriptionCues([row, row]), { message: 'invalid_output' });
});

test('requires independently printed totals, checks each page and preserves exact signed amounts', () => {
  const summary = {opening:'100.0001',closing:'102.0001',debit:'0.10',credit:'2.10',currency:'KWD',debitCount:1,creditCount:1};
  const pages = [
    {pageNumber:1,rows:parseGemmaRows('[["2026-11-02","debit","0.10 DR","102.0001"]]')},
    {pageNumber:2,rows:parseGemmaRows('[["2026-11-01","credit","2.10 CR","102.1001"]]')},
  ];
  const result = verifyStatementLedger(pages, 2, summary);
  assert.equal(result.financial.printedOrder, 'descending');
  assert.deepEqual(result.rows.map(({page,direction,amount})=>[page,direction,amount]),[[1,'debit','0.10'],[2,'credit','2.10']]);
  const rejected = {message:'statement_evidence_mismatch'};
  assert.throws(()=>verifyStatementLedger(pages.slice(0,1), 2, summary), rejected);
  assert.throws(()=>verifyStatementLedger(pages, 2, {...summary,creditCount:2}), rejected);
  assert.throws(()=>verifyStatementLedger(pages, 2, {...summary,closing:'102.0002'}), rejected);
  const alteredBalance = [{...pages[0],rows:parseGemmaRows('[["2026-11-02","debit","0.10 DR","102.0002"]]')}, pages[1]];
  assert.throws(()=>verifyStatementLedger(alteredBalance, 2, summary), rejected);
});

test('reads summary fields on the vision account in a separate bounded request', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(url.includes('/accounts/'+environment.BANKVERTO_GEMMA_ACCOUNT_ID+'/'));
    const body = JSON.parse(init.body);
    assert.equal(body.max_completion_tokens,600);
    assert.equal(body.messages[0].content.length,2);
    assert.match(body.messages[0].content[0].text,/Do not compute totals/);
    assert.equal(body.messages[0].content[1].type,'image_url');
    return result({currency:'INR',debitCount:1,opening:'120.50',conflicting:false,unexpected:'discard'});
  });
  const provider=createStatementWorkersAi(environment);
  await assert.rejects(provider.readPrintedSummary([]),{message:'invalid_summary_images'});
  const summary=await provider.readPrintedSummary([image]);
  assert.equal(summary.opening,'120.50');
  assert.equal(Object.hasOwn(summary,'unexpected'),false);
  assert.equal(fetch.mock.callCount(),1);
});

test('reconciles a complete balance chain with a printed closing balance and independent page counts', () => {
  const pages = [
    {pageNumber:1,rows:parseGemmaRows('[["2026-11-01","Credit","2.10","102.1001"]]')},
    {pageNumber:2,rows:[]},
    {pageNumber:3,rows:parseGemmaRows('[["2026-11-02","Debit","0.10 DR","102.0001"]]')},
  ];
  const summary = {opening:null,closing:'102.0001',debit:null,credit:'2.10',
    debitCount:null,creditCount:null,currency:'KWD'};
  const counts = [1,0,1];
  const ledger = verifyStatementLedger(pages,3,summary,counts);
  assert.deepEqual(ledger.financial,{...summary,printedOrder:'ascending',pageCounts:counts});
  const rejected = {message:'statement_evidence_mismatch'};
  assert.throws(()=>verifyStatementLedger(pages,3,summary),rejected);
  assert.throws(()=>verifyStatementLedger(pages,3,summary,[0,1,1]),rejected);
  assert.throws(()=>verifyStatementLedger(pages,3,{...summary,closing:null},counts),rejected);
  assert.throws(()=>verifyStatementLedger(pages,3,{...summary,credit:'2.20'},counts),rejected);
  assert.throws(()=>verifyStatementLedger(pages,3,{...summary,conflicting:true},counts),rejected);
  const missingBalance = [{...pages[0],rows:[['2026-11-01','Credit','2.10',null]]},...pages.slice(1)];
  assert.throws(()=>verifyStatementLedger(missingBalance,3,summary,counts),rejected);
});

test('omitted summary fields use independent row counts and preserve DR balances', async context => {
  const responses = [
    {closing:'95.00 DR',currency:'INR',conflicting:false},
    1,
  ];
  const fetch = context.mock.method(globalThis, 'fetch', async () => result(responses.shift()));
  const provider = createStatementWorkersAi(environment);
  const summary = await provider.readPrintedSummary([image]);
  assert.equal(summary.opening, null);
  assert.equal(summary.debitCount, null);
  const pageCount = await provider.countPageTransactions(image);
  const rows = parseGemmaRows('[["2026-11-01","Credit","5.00 CR","95.00 DR"]]');
  const pages = [{pageNumber:1,rows}];

  const verified = verifyStatementLedger(pages, 1, summary, [pageCount]);
  assert.equal(verified.financial.closing, '-95.00');
  assert.equal(verified.rows[0].balance, '-95.00');
  assert.throws(() => verifyStatementLedger(pages, 1, summary, [0]), {
    message:'statement_evidence_mismatch', cause:'page_row_count_mismatch',
  });
  assert.equal(fetch.mock.callCount(), 2);
});

test('counts posted rows in a separate Gemma request with image input only', async context => {
  const responses = [3,null];
  const fetch = context.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.ok(url.includes('/accounts/'+environment.BANKVERTO_GEMMA_ACCOUNT_ID+'/'));
    const {messages,store} = JSON.parse(init.body);
    assert.equal(store,false);
    assert.equal(messages.length,1);
    assert.equal(messages[0].content[1].type,'image_url');
    assert.match(messages[0].content[0].text,/Count the posted transaction rows/);
    return result(responses.shift());
  });
  const provider = createStatementWorkersAi(environment);
  assert.equal(await provider.countPageTransactions(image),3);
  await assert.rejects(provider.countPageTransactions(image),{message:'statement_evidence_mismatch'});
  assert.equal(fetch.mock.callCount(),2);
});
