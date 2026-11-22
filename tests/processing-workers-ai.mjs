import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { createStatementWorkersAi, parseGemmaRows } from '../lib/processing/workers-ai.mjs';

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
      return result({currency:'INR',rows:[['2026-11-01','Credit','2.20','10.00 DR'],['2026-11-02','Grocery','0.10 DR',null]]});
    }
    assert.ok(url.endsWith('/@cf/qwen/qwen3.8-27b'));
    assert.ok(url.includes(`/accounts/${environment.BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID}/`));
    assert.equal(init.headers.Authorization, 'Bearer synthetic-description-token');
    assert.deepEqual(JSON.parse(body.messages[1].content), [{ index: 0, direction: 'credit', narration: 'UPI CREDIT' }]);
    assert.ok(body.messages.every(message => typeof message.content === 'string'));
    return result([[0, 'Payment received via UPI']]);
  });
  const client = createStatementWorkersAi(environment);
  const extraction = await client.extractPage(image);
  assert.equal(extraction.currency,'INR');
  assert.deepEqual(extraction.rows,[['2026-11-01','Credit','2.20','-10.00'],['2026-11-02','Grocery','-0.10',null]]);
  assert.deepEqual(await client.describeTransactions([{...row,amount:'200.00',account:'test'}]), [
    {index:0,label:'Payment received via UPI'},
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

test('allows an unreported currency and dates printed out of order without reconciliation', async context => {
  context.mock.method(globalThis,'fetch',async()=>result({rows:[['2026-11-02','Credit','2.20',null],['2026-11-01','Debit','-0.10',null]]}));
  const page = await createStatementWorkersAi(environment).extractPage(image);
  assert.equal(page.currency,null);
  assert.equal(page.rows.length,2);
  assert.throws(()=>parseGemmaRows('[["2026-02-30","Invalid date","2.20",null]]'),{message:'invalid_output'});
});
