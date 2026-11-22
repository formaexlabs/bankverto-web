import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { createStatementWorkersAi, createStatementVision, parseVisionRows } from '../lib/processing/workers-ai.mjs';

const environment = {
  GROQ_API_KEY: 'synthetic-vision-token',
  BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32),
  BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN: 'synthetic-description-token',
};

const image = Buffer.from([255, 216, 255, 217]);
const row = { direction: 'credit', minimizedNarration: 'UPI CREDIT' };
const groqResult = (value, finish_reason = 'stop') => Response.json({choices:[{finish_reason,message:{content:JSON.stringify(value)}}]});
const result = (value, finish_reason = 'stop') => Response.json({
  success: true, result: { choices: [{ finish_reason, message: { content: JSON.stringify(value) } }] },
});

test('checks vision and description credentials independently', () => {
  assert.throws(() => createStatementWorkersAi({}), {message:'provider_setup_pending'});
  assert.throws(() => createStatementVision({}), {message:'provider_setup_pending'});
  assert.equal(createStatementVision({GROQ_API_KEY:'synthetic'}).model,'qwen/qwen3.8-27b');
  assert.equal(typeof createStatementWorkersAi({...environment,GROQ_API_KEY:undefined}).describeTransactions,'function');
});

test('routes page images and minimized narration to their own accounts', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === 'https://api.groq.com/openai/v1/chat/completions') {
      assert.equal(body.model,'qwen/qwen3.8-27b');
      assert.match(body.messages[0].content[0].text,/separate entries even when their dates/);
      for (const step of ['1. Cross-check','2. Use the printed statement period','3. For a partially readable amount','4. Keep identifiable posted rows']) {
        assert.ok(body.messages[0].content[0].text.includes(step));
      }
      assert.deepEqual(body.response_format,{type:'json_object'});
      assert.equal(init.headers.Authorization, 'Bearer synthetic-vision-token');
      assert.match(body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,/);
      assert.match(body.messages[0].content[2].text,/Embedded PDF text.*source data/);
      assert.ok(body.messages[0].content[2].text.endsWith(JSON.stringify('Credit 2.20')));
      return groqResult({currency:'INR',rows:[['2026-11-01','Credit','2.20','10.00 DR'],['2026-11-02','Grocery','0.10 DR',null]]});
    }
    assert.equal(body.store,false);
    assert.ok(url.endsWith('/@cf/qwen/qwen3.8-27b'));
    assert.ok(url.includes(`/accounts/${environment.BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID}/`));
    assert.equal(init.headers.Authorization, 'Bearer synthetic-description-token');
    assert.deepEqual(JSON.parse(body.messages[1].content), [{ index: 0, direction: 'credit', narration: 'UPI CREDIT' }]);
    assert.ok(body.messages.every(message => typeof message.content === 'string'));
    return result([[0, 'Payment received via UPI']]);
  });
  const client = createStatementWorkersAi(environment);
  const extraction = await createStatementVision(environment).extractPage(image, undefined, 'Credit 2.20');
  assert.equal(extraction.currency,'INR');
  assert.deepEqual(extraction.rows,[['2026-11-01','Credit','2.20','-10.00'],['2026-11-02','Grocery','-0.10',null]]);
  assert.deepEqual(await client.describeTransactions([{...row,amount:'200.00',account:'test'}]), [
    {index:0,label:'Payment received via UPI'},
  ]);
  assert.equal(fetch.mock.callCount(), 2);
});

test('rejects truncated extraction without retrying or switching accounts', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => groqResult([], 'length'));
  await assert.rejects(createStatementVision(environment).extractPage(image), { message: 'output_truncated' });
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
  context.mock.method(globalThis,'fetch',async()=>groqResult({rows:[['2026-11-02','Credit','2.20',null],['2026-11-01','Debit','-0.10',null]]}));
  const page = await createStatementVision(environment).extractPage(image);
  assert.equal(page.currency,null);
  assert.equal(page.rows.length,2);
  assert.deepEqual(parseVisionRows('[[null,null,"-0.10",null]]'),[[null,null,'-0.10',null]]);
  assert.throws(()=>parseVisionRows('[["2026-02-30","Invalid date","2.20",null]]'),{message:'invalid_output'});
});

test('backs off once for a short Groq rate-limit response', async context => {
  let calls = 0;
  const fetch = context.mock.method(globalThis,'fetch',async () => ++calls === 1 ?
    new Response(null,{status:429,headers:{'retry-after':'1'}}) : groqResult({rows:[]}));
  const result = await createStatementVision(environment).extractPage(image);
  assert.deepEqual(result.rows,[]);
  assert.equal(fetch.mock.callCount(),2);
});
