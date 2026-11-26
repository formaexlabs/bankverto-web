import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { createStatementWorkersAi, createStatementVision, parseVisionRows } from '../lib/processing/workers-ai.mjs';

const environment = {
  BANKVERTO_ZERO_ROW_SHADOW_MODEL: 'off',
  BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  BANKVERTO_VISION_CLOUDFLARE_API_TOKEN: 'synthetic-vision-token',
  BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32),
  BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN: 'synthetic-description-token',
};

const image = Buffer.from([255, 216, 255, 217]);
const row = { direction: 'credit', minimizedNarration: 'UPI CREDIT' };
const result = (value, finish_reason = 'stop') => Response.json({
  success: true, result: { choices: [{ finish_reason, message: { content: JSON.stringify(value) } }] },
});

test('checks vision and description credentials independently', () => {
  assert.throws(() => createStatementWorkersAi({}), {message:'provider_setup_pending'});
  assert.throws(() => createStatementVision({}), {message:'provider_setup_pending'});
  assert.equal(createStatementVision(environment).model,'@cf/google/gemma-4-26b-a4b-it');
  assert.equal(typeof createStatementWorkersAi({...environment,BANKVERTO_VISION_CLOUDFLARE_API_TOKEN:undefined}).suggestDescriptionCues,'function');
});

test('routes page images and minimized narration to their own accounts', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith('/@cf/google/gemma-4-26b-a4b-it')) {
      assert.ok(url.includes(`/accounts/${environment.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID}/`));
      assert.equal(body.store,false);
      assert.deepEqual(body.response_format,{type:'json_object'});
      assert.deepEqual(body.chat_template_kwargs,{enable_thinking:false});
      assert.match(body.messages[0].content[0].text,/however you judge best/);
      assert.equal(init.headers.Authorization, 'Bearer synthetic-vision-token');
      assert.match(body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,/);
      assert.match(body.messages[0].content[2].text,/Embedded PDF text.*source data/);
      assert.ok(body.messages[0].content[2].text.endsWith(JSON.stringify('Credit 2.20')));
      return result({currency:'INR',opening_balance:'12.20',closing_balance:'12.10',rows:[{date:'2026-11-01',narration:'Credit',amount:'2.20',balance:'10.00 DR'},{date:'2026-11-02',narration:'Grocery',amount:'0.10 DR',balance:null}]});
    }
    assert.equal(body.store,false);
    assert.ok(url.endsWith('/@cf/qwen/qwen3.8-27b'));
    assert.ok(url.includes(`/accounts/${environment.BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID}/`));
    assert.equal(init.headers.Authorization, 'Bearer synthetic-description-token');
    assert.deepEqual(JSON.parse(body.messages[1].content), [{ index: 0, direction: 'credit', narration: 'UPI CREDIT' }]);
    assert.ok(body.messages.every(message => typeof message.content === 'string'));
    return result([[0, 'upi_in']]);
  });
  const client = createStatementWorkersAi(environment);
  const extraction = await createStatementVision(environment).extractPage(image, undefined, 'Credit 2.20');
  assert.equal(extraction.currency,'INR');
  assert.equal(extraction.openingBalance,'12.20');
  assert.equal(extraction.closingBalance,'12.10');
  assert.deepEqual(extraction.rows,[['2026-11-01','Credit','2.20','-10.00'],['2026-11-02','Grocery','-0.10',null]]);
  assert.deepEqual(await client.suggestDescriptionCues([{...row,amount:'200.00',account:'test'}]), [
    {index:0,cue:'upi_in'},
  ]);
  assert.equal(fetch.mock.callCount(), 2);
});

test('rejects truncated extraction without retrying or switching accounts', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => result([], 'length'));
  await assert.rejects(createStatementVision(environment).extractPage(image), { message: 'output_truncated' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('rejects descriptions that contradict direction or repeat a row', async context => {
  const responses = [[[0, 'upi_out']], [[0, 'upi_in'], [0, 'upi_in']]];
  context.mock.method(globalThis, 'fetch', async () => result(responses.shift()));
  const client = createStatementWorkersAi(environment);
  assert.deepEqual(await client.suggestDescriptionCues([row]), []);
  assert.deepEqual(await client.suggestDescriptionCues([row, row]), []);
});

test('AI suggestions see only minimized merchant, without account or reference data',async context=>{
  const raw='PRCR/ZEPTO MARKETPLACE P/560068';
  const row={direction:'debit',merchant:'ZEPTO MARKETPLACE',
    original:raw,rail:'card'};
  const fetch=context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    assert.match(url,/@cf\/qwen\/qwen3.8-27b$/);
    const modelInput=JSON.parse(body.messages[1].content);
    assert.deepEqual(modelInput,[{index:0,direction:'debit',merchant:'ZEPTO MARKETPLACE',rail:'card'}]);
    assert(!JSON.stringify(modelInput).includes('560068'));
    assert(!JSON.stringify(modelInput).includes('PRCR/'));
    assert.equal(body.store,false);
    assert.equal(body.chat_template_kwargs.enable_thinking,false);
    return result([[0,'Groceries','ZEPTO']]);
  });
  assert.deepEqual(await createStatementWorkersAi(environment).suggestMerchantCategories([row]),
    [{index:0,category:'Groceries',evidence:'ZEPTO'}]);
  assert.equal(fetch.mock.callCount(),1);
});
test('AI category parser rejects unknown enums, duplicate results and ungrounded evidence',async context=>{
  const reply=[
    [[0,'Crypto trading','ZEPTO']],
    [[0,'Groceries','NOT PRINTED']],
    [[0,'Income','ZEPTO']],
    [[0,'Groceries','ZEPTO'],[0,'Food & Dining','ZEPTO']],
  ];
  context.mock.method(globalThis,'fetch',async()=>result(reply.shift()));
  const row={direction:'debit',merchant:'ZEPTO MARKETPLACE',
    original:'PRCR/ZEPTO MARKETPLACE P/560068',rail:'card'};
  const provider=createStatementWorkersAi(environment);
  for(let i=0;i<4;i++)assert.deepEqual(await provider.suggestMerchantCategories([row]),[]);
});

test('allows an unreported currency and dates printed out of order without reconciliation', async context => {
  context.mock.method(globalThis,'fetch',async()=>result({rows:[['2026-11-02','Credit','2.20',null],['2026-11-01','Debit','-0.10',null]]}));
  const page = await createStatementVision(environment).extractPage(image);
  assert.equal(page.currency,null);
  assert.equal(page.rows.length,2);
  assert.deepEqual(parseVisionRows('[[null,null,"-0.10",null]]'),[[null,null,'-0.10',null]]);
  assert.deepEqual(parseVisionRows('[[null,null,"1,23,456.70",null]]'),[[null,null,'123456.70',null]]);
  assert.throws(()=>parseVisionRows('[["2026-02-30","Invalid date","2.20",null]]'),{message:'invalid_output'});
});

test('reports the Workers AI rate limit without replaying a page', async context => {
  const fetch = context.mock.method(globalThis,'fetch',async () =>
    new Response(null,{status:429,headers:{'retry-after':'1'}}));
  await assert.rejects(createStatementVision(environment).extractPage(image), {message:'provider_rate_limited'});
  assert.equal(fetch.mock.callCount(),1);
});

test('preserves decimal lexemes when Gemma returns numeric amounts', async context => {
  context.mock.method(globalThis,'fetch',async()=>Response.json({
    success:true,result:{choices:[{finish_reason:'stop',message:{
      content:'{"currency":"INR","rows":[["2026-11-03","Payment",-127.85,"4,355.05"],["2026-11-04","Credit",9007199254740991.1234,null]]}',
    }}]},
  }));
  const got = await createStatementVision(environment).extractPage(image);
  assert.deepEqual(got.rows.map(row=>row.slice(2)),[['-127.85','4355.05'],['9007199254740991.1234',null]]);
});

test('normalizes named vision rows and unicode minus without guessing ambiguous amounts', () => {
  assert.deepEqual(parseVisionRows('[{"date":"2026-11-01","narration":"Fare","amount":" −12.50 "}]'),
    [['2026-11-01','Fare','-12.50',null]]);
  assert.throws(()=>parseVisionRows('[["2026-11-01","Fare","12,50",null]]'),
    {message:'invalid_output',cause:'invalid_money'});
});

test('normalizes unambiguous model dates and rejects ambiguous or impossible dates', () => {
  const parse = date => parseVisionRows(JSON.stringify([[date,'Fare','-12.50',null]]))[0][0];
  for (const date of [' 2026/11/3 ', '2026-11-3']) assert.equal(parse(date),'2026-11-03');
  for (const date of ['23/11/2026','11/23/2026']) assert.equal(parse(date),'2026-11-23');
  for (const date of ['03/11/2026','31/02/2026']) assert.throws(()=>parse(date),{cause:'invalid_date'});
});

test('normalizes named months and uses a stated ordering for ambiguous numeric dates', () => {
  const parse = (date, order) => parseVisionRows(JSON.stringify([[date,'Fare','-12.50',null]]),order)[0][0];
  for (const date of ['3 November 2026','Nov. 3, 2026','03-Nov-2026']) {
    assert.equal(parse(date),'2026-11-03');
  }
  assert.equal(parse('03/11/2026','DMY'),'2026-11-03');
  assert.equal(parse('03/11/2026','MDY'),'2026-03-11');
  assert.throws(()=>parse('31 February 2026'),{cause:'invalid_date'});
});

test('reads explicit decimal-comma evidence without changing JSON numeric values', async context => {
  context.mock.method(globalThis,'fetch',async()=>Response.json({
    success:true,result:{choices:[{finish_reason:'stop',message:{
      content:'{"currency":"EUR","decimal_separator":"comma","rows":[["2026-11-03","Transfer","1.234,50",1234.5000],["2026-11-04","Fare","12,50 DR","1.222,00"]]}',
    }}]},
  }));
  const page = await createStatementVision(environment).extractPage(image);
  assert.deepEqual(page.rows.map(row=>row.slice(2)),[['1234.50','1234.5000'],['-12.50','1222.00']]);
});

test('accepts an omitted running balance and equivalent named descriptions without dropping rows', () => {
  const rows = [['2026-11-01','Fare','-12.50'],
    {date:'2026-11-02',description:'Refund',amount:'12.50'}];
  assert.deepEqual(parseVisionRows(JSON.stringify(rows)),
    [['2026-11-01','Fare','-12.50',null],['2026-11-02','Refund','12.50',null]]);
  assert.throws(()=>parseVisionRows('[{"date":"2026-11-02","description":"Refund","narration":"Debit","amount":"12.50"}]'),
    {cause:'invalid_row_shape'});
});

test('maps provider-declared column roles in any order and rejects conflicting amount columns', async context => {
  let data = {currency:'EUR',decimal_separator:'comma',
    columns:['balance','credit','ignore','date','debit','narration'],
    rows:[['1.000,00',null,'reference','2026-11-03','12,50','Fare'],
      [1012.50,'12,50',null,'2026-11-04',null,'Refund']]};
  context.mock.method(globalThis,'fetch',async()=>result(data));
  const vision = createStatementVision(environment);
  assert.deepEqual((await vision.extractPage(image)).rows,[
    ['2026-11-03','Fare','-12.50','1000.00'],
    ['2026-11-04','Refund','12.50','1012.5'],
  ]);
  data.rows[0][1] = '12,50';
  await assert.rejects(vision.extractPage(image),{cause:'invalid_money'});
  data = {columns:['narration','date','amount'],rows:[['Fare','2026-11-03',-12.5]]};
  assert.deepEqual((await vision.extractPage(image)).rows,[['2026-11-03','Fare','-12.5',null]]);
  data.columns.push('amount');
  await assert.rejects(vision.extractPage(image),{cause:'invalid_columns'});
});


test('distinguishes transport, provider timeout and cancellation without repeating paid extraction', async context => {
  let failure = new TypeError('synthetic network failure');
  const fetch = context.mock.method(globalThis, 'fetch', async () => { throw failure; });
  const vision = createStatementVision(environment);
  await assert.rejects(vision.extractPage(image), {message:'provider_unreachable'});
  failure = new DOMException('synthetic timeout','TimeoutError');
  await assert.rejects(vision.extractPage(image), {message:'provider_timeout'});
  failure = new DOMException('synthetic cancellation','AbortError');
  await assert.rejects(vision.extractPage(image), {message:'provider_cancelled'});
  assert.equal(fetch.mock.callCount(),3);
});

test('an exhausted job deadline or caller cancellation never sends a paid request', async context => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => result({rows:[]}));
  const vision = createStatementVision(environment);
  await assert.rejects(vision.extractPage(image, AbortSignal.abort(new DOMException('deadline','TimeoutError'))), {message:'worker_deadline_exceeded'});
  await assert.rejects(vision.extractPage(image, AbortSignal.abort()), {message:'provider_cancelled'});
  assert.equal(fetch.mock.callCount(),0);
});

test('vision timeout is configurable and bounded without changing enrichment timeout', async context => {
  const observed = [];
  const original = AbortSignal.timeout;
  context.mock.method(AbortSignal, 'timeout', ms => { observed.push(ms); return original(ms); });
  context.mock.method(globalThis, 'fetch', async url => url.includes('/@cf/google/') ? result({rows:[]}) : result([[0,'upi_in']]));
  for (const override of [undefined,'90000','0','999999','bad']) {
    await createStatementVision({...environment,BANKVERTO_VISION_TIMEOUT_MS:override}).extractPage(image);
  }
  await createStatementWorkersAi(environment).suggestDescriptionCues([row]);
  assert.deepEqual(observed,[120000,90000,120000,120000,120000,50000]);
});

test('classifies interrupted response bodies instead of reporting malformed provider output', async context => {
  const fetch = context.mock.method(globalThis,'fetch',async()=>({
    ok:true,status:200,json:async()=>{throw new DOMException('response interrupted','TimeoutError');},
  }));
  await assert.rejects(createStatementVision(environment).extractPage(image),{message:'provider_timeout'});
  assert.equal(fetch.mock.callCount(),1);
});


test('explicit recovery sends bounded detail and adjacent evidence once, without automatic replay',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async (_url,init)=>{
    const body=JSON.parse(init.body);
    assert.equal(body.max_completion_tokens,9000);
    const items=body.messages[0].content;
    assert.equal(items.filter(i=>i.type==='image_url').length,3);
    assert.ok(items.some(i=>i.type==='text'&&i.text.includes('Never import a transaction from an adjacent page')&&i.text.includes('Synthetic continuation')));
    return result({rows:[['2026-11-01','Synthetic continuation','1.00',null]]});
  });
  const vision=createStatementVision(environment);
  const extracted=await vision.extractPage(image,undefined,'Page text',{
    recoverTruncation:true,detailImages:[image,image],boundaryContext:{previous:'Synthetic continuation',next:''}
  });
  assert.equal(extracted.rows.length,1);
  assert.equal(fetch.mock.callCount(),1);
  await assert.rejects(vision.extractPage(image,undefined,'',{boundaryContext:{previous:'x'.repeat(2001)}}),{message:'invalid_boundary_context'});
  assert.equal(fetch.mock.callCount(),1);
});

test('boundary images are explicitly labeled context and do not trigger additional extraction requests',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async (_url,init)=>{
    const content=JSON.parse(init.body).messages[0].content;
    assert.equal(content.filter(i=>i.type==='image_url').length,3);
    assert.ok(content.some(i=>i.type==='text'&&i.text.includes('Previous page bottom edge: context only')));
    assert.ok(content.some(i=>i.type==='text'&&i.text.includes('Next page top edge: context only')));
    return result({rows:[['2026-11-01','Synthetic continuation','1.00',null]]});
  });
  const vision=createStatementVision(environment);
  assert.equal((await vision.extractPage(image,undefined,'',{boundaryContext:{previousImage:image,nextImage:image}})).rows.length,1);
  assert.equal(fetch.mock.callCount(),1);
});


test('Gemma is the sole vision authority even with legacy Clef flags',async context=>{
  let data={rows:[]};
  const fetch=context.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.endsWith('/@cf/google/gemma-4-26b-a4b-it'));
    return result(data);
  });
  const vision=createStatementVision({...environment,BANKVERTO_ZERO_ROW_SHADOW_MODEL:'clef',BANKVERTO_ZERO_ROW_REVIEW:'1'});
  assert.deepEqual(await vision.extractPage(image),{rows:[],currency:null,openingBalance:null,closingBalance:null,coverage:'no_transactions'});
  data={currency:'INR',opening_balance:'100.00',closing_balance:'500.00',rows:[['2026-11-01','Transfer','1.00','101.00']]};
  const page=await vision.extractPage(image);
  assert.equal(page.coverage,'transactions');
  assert.equal(page.closingBalance,'500.00');
  assert.deepEqual(page.rows,data.rows);
  assert.equal(fetch.mock.callCount(),2);
});
test('ambiguous dates are not inferred from other rows; only model-declared ordering is used',()=>{
  const raw=JSON.stringify([['03/11/2026','A','1.00',null],['23/11/2026','B','2.00',null]]);
  assert.throws(()=>parseVisionRows(raw),{cause:'invalid_date'});
  assert.deepEqual(parseVisionRows(raw,'DMY').map(r=>r[0]),['2026-11-03','2026-11-23']);
});

test('model titles and confidence remain optional enrichment metadata',async context=>{
  const original='123456789012:Int.Pd:01-11-2025';
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.deepEqual(JSON.parse(JSON.parse(init.body).messages[1].content),[{index:0,direction:'credit',merchant:'Int.Pd',rail:'bank_event'}]);
    return result([[0,'Interest Income','Int.Pd','Savings interest credited',0.92]]);
  });
  assert.deepEqual(await createStatementWorkersAi(environment).suggestMerchantCategories([{original,merchant:'Int.Pd',rail:'bank_event',direction:'credit'}]),[{index:0,category:'Interest Income',evidence:'Int.Pd',title:'Savings interest credited',confidence:0.92}]);
});

test('unified JSON classification covers unfamiliar rails and isolates invalid rows',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    assert.deepEqual(body.response_format,{type:'json_object'});
    assert.equal(body.store,false);
    const inputs=JSON.parse(body.messages[1].content);
    assert.equal(inputs.length,3);
    assert.ok(inputs.every(x=>Object.keys(x).sort().join(',')==='direction,index,narration'));
    assert.doesNotMatch(JSON.stringify(inputs),/123456789012|privatehandle|1700\.00|@/);
    return result({items:[
      {index:0,kind:'investment',category:'Investments',title:'Monthly brokerage',is_p2p:false,confidence:.9,evidence:'BROKERAGE'},
      {index:1,kind:'bank_event',category:'Interest Income',title:'Deposit interest credited',is_p2p:false,confidence:.9,evidence:'Int'},
      {index:2,kind:'merchant_purchase',category:'Food & Dining',title:'Invented merchant',is_p2p:false,confidence:.9,evidence:'NOT PRINTED'},
    ]});
  });
  const proposals=await createStatementWorkersAi(environment).classifyTransactions([
    {direction:'debit',rawNarration:'SEPA BROKERAGE 123456789012'},
    {direction:'credit',rawNarration:'123456789012 Int:1700.00 and TAX:0.00'},
    {direction:'debit',rawNarration:'UPI/privatehandle@bank'}
  ]);
  assert.equal(fetch.mock.callCount(),1);
  assert.deepEqual(proposals.map(p=>[p.index,p.category,p.title]),[[0,'Investments','Monthly brokerage'],[1,'Interest Income','Deposit interest credited']]);
});
test('legacy JSON object wrappers and four-field results are accepted',async context=>{
  context.mock.method(globalThis,'fetch',async()=>result({items:[[0,'Groceries','ZEPTO','Grocery purchase']]}));
  const proposal=await createStatementWorkersAi(environment).suggestMerchantCategories([{direction:'debit',merchant:'ZEPTO MARKETPLACE',original:'PRCR/ZEPTO MARKETPLACE/123456789012',rail:'card'}]);
  assert.deepEqual(proposal,[{index:0,category:'Groceries',evidence:'ZEPTO',title:'Grocery purchase'}]);
});
test('locally matched adjustments are not sent to Qwen and receive a neutral review title',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const inputs=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(inputs,[{index:1,direction:'debit',narration:'SWIGGY'}]);
    return result({items:[{index:1,kind:'merchant_purchase',category:'Food & Dining (expense)',title:'Swiggy',is_p2p:false,confidence:.9,evidence:'SWIGGY'}]});
  });
  const proposals=await createStatementWorkersAi(environment).classifyTransactions([
    {direction:'credit',rawNarration:'CRA/123456789012/ADJ',possibleAdjustment:true},
    {direction:'debit',rawNarration:'SWIGGY'}
  ]);
  assert.equal(fetch.mock.callCount(),1);
  assert.deepEqual(proposals.map(p=>[p.index,p.title,p.category]),[[0,'Possible bank adjustment',null],[1,'Swiggy','Food & Dining']]);
});

test('statement balance labels accept exact aliases and zero while malformed optional labels do not discard the ledger',async context=>{
 let data={currency:'KWD',openingBalance:'0.0000',closing_balance:'1.0001',closingBalance:'1.0001',rows:[{date:'2026-11-01',description:'Deposit',amount:'1.0001',running_balance:'1.0001'}]};
 context.mock.method(globalThis,'fetch',async()=>result(data));
 const vision=createStatementVision(environment);
 let page=await vision.extractPage(image);
 assert.equal(page.openingBalance,'0.0000');assert.equal(page.closingBalance,'1.0001');assert.equal(page.rows[0][3],'1.0001');
 data={...data,opening_balance:'unreadable',closingBalance:'1.0002'};
 page=await vision.extractPage(image);
 assert.equal(page.openingBalance,null);assert.equal(page.closingBalance,null);assert.equal(page.rows.length,1);
 data={...data,rows:[],opening_balance:'0.0000',closingBalance:'1.0001'};
 page=await vision.extractPage(image);
 assert.equal(page.openingBalance,'0.0000');assert.equal(page.closingBalance,'1.0001');assert.equal(page.coverage,'no_transactions');
});
