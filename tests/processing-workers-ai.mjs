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
    if (url.includes('/accounts/'+environment.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID+'/')) {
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
    assert.ok(url.endsWith('/@cf/meta/llama-3.3-70b-instruct-fp8-fast'));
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
    assert.match(url,/@cf\/meta\/llama-3\.3-70b-instruct-fp8-fast$/);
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
  assert.deepEqual(parseVisionRows('[ ["2026-02-30","Invalid date","2.20",null] ]'),[[null,'Invalid date','2.20',null]]);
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
  assert.deepEqual(parseVisionRows('[["2026-11-01","Fare","12,50",null]]'),[['2026-11-01','Fare',null,null]]);
});

test('normalizes unambiguous model dates and retains ambiguous or impossible dates for review', () => {
  const parse = date => parseVisionRows(JSON.stringify([[date,'Fare','-12.50',null]]))[0][0];
  for (const date of [' 2026/11/3 ', '2026-11-3']) assert.equal(parse(date),'2026-11-03');
  for (const date of ['23/11/2026','11/23/2026']) assert.equal(parse(date),'2026-11-23');
  for (const date of ['03/11/2026','31/02/2026']) assert.equal(parse(date),null);
});

test('normalizes named months and uses a stated ordering for ambiguous numeric dates', () => {
  const parse = (date, order) => parseVisionRows(JSON.stringify([[date,'Fare','-12.50',null]]),order)[0][0];
  for (const date of ['3 November 2026','Nov. 3, 2026','03-Nov-2026']) {
    assert.equal(parse(date),'2026-11-03');
  }
  assert.equal(parse('03/11/2026','DMY'),'2026-11-03');
  assert.equal(parse('03/11/2026','MDY'),'2026-03-11');
  assert.equal(parse('31 February 2026'),null);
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

test('maps provider-declared column roles in any order and retains conflicting amount columns for review', async context => {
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
  assert.equal((await vision.extractPage(image)).rows[0][2],null);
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

test('vision timeout uses fixed 55s budget without changing 50s enrichment timeout', async context => {
  const observed = [];
  const original = AbortSignal.timeout;
  context.mock.method(AbortSignal, 'timeout', ms => { observed.push(ms); return original(ms); });
  context.mock.method(globalThis, 'fetch', async url => url.includes('/accounts/'+environment.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID+'/') ? result({rows:[]}) : result([[0,'upi_in']]));
  await createStatementVision(environment).extractPage(image);
  await createStatementWorkersAi(environment).suggestDescriptionCues([row]);
  assert.deepEqual(observed,[55000,50000]);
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
  assert.equal(parseVisionRows(raw)[0][0],null);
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

test('compact classification deduplicates and validates direction, with redacted IDs and opaque handles',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);
    assert.match(url,/(?:gpt-oss-120b|llama-3\.3-70b-instruct-fp8-fast)$/);
    assert.deepEqual(body.response_format,{type:'json_object'});
    assert.equal(body.store,false);assert.equal(body.chat_template_kwargs.enable_thinking,false);
    const inputs=JSON.parse(body.messages[1].content);
    assert.equal(inputs.length,2);
    assert.ok(inputs.every(x=>Array.isArray(x)&&x.length===3));
    assert.doesNotMatch(JSON.stringify(inputs),/123456789012|privatehandle|1700\.00|@/);
    return result({r:[[0,26,'Monthly brokerage',null,0,90],[1,21,'Deposit interest credited',null,0,90]]});
  });
  const proposals=await createStatementWorkersAi(environment).classifyTransactions([
    {direction:'debit',rawNarration:'SEPA BROKERAGE 123456789012'},
    {direction:'credit',rawNarration:'123456789012 Int:1700.00 and TAX:0.00'},
    {direction:'debit',rawNarration:'UPI/privatehandle@bank'},
    {direction:'debit',rawNarration:'SEPA BROKERAGE 123456789013'}
  ]);
  assert.equal(fetch.mock.callCount(),1);
  assert.deepEqual(proposals.map(p=>[p.index,p.category,p.title]),[[0,'Investments','Monthly brokerage'],[1,'Interest Income','Deposit interest credited'],[3,'Investments','Monthly brokerage']]);
});
test('fallback on malformed JSON and persistent 429; authorization rechecked before fallback',async context=>{
  let n=0; const fetch=context.mock.method(globalThis,'fetch',async(url)=>{
    assert.match(url,/(?:llama-3\.3-70b-instruct-fp8-fast|llama-3\.1-8b-instruct-fp8-fast)$/);
    n++;
    if(n===1||n===2)return new Response('',{status:429});
    if(n===4||n===6)return result({wrong:[]});
    return result({r:[[0,1,'Food order','Swiggy',0,96]]});
  });
  const client=createStatementWorkersAi(environment),rows=[{direction:'debit',rawNarration:'SWIGGY'}];
  const noSleep={sleep:async()=>{}};
  const a=await client.classifyTransactions(rows,undefined,noSleep);assert.equal(a[0].model,'@cf/meta/llama-3.1-8b-instruct-fp8-fast');
  const b=await client.classifyTransactions(rows,undefined,noSleep);assert.equal(b[0].category,'Food & Dining');
  let authorizations=0;await assert.rejects(client.classifyTransactions(rows,undefined,{authorize:async()=>++authorizations===1,sleep:async()=>{}}),/consent_required/);
  assert.equal(fetch.mock.callCount(),6);
});
test('split malformed/truncated primary and fallback; valid child groups survive',async context=>{
  let n=0;
  context.mock.method(globalThis,'fetch',async(url,init)=>{
    const inputs=JSON.parse(JSON.parse(init.body).messages[1].content);
    n++;if(inputs.length>5)return result({},'length');
    return result({r:inputs.map(([id])=>[id,14,'Bank fee',null,0,95])});
  });
  const rows=['ALPHA','BRAVO','CHARLIE','DELTA','ECHO','FOXTROT','GOLF','HOTEL','INDIA','JULIET'].map(rawNarration=>({direction:'debit',rawNarration}));
  const p=await createStatementWorkersAi(environment).classifyTransactions(rows);
  assert.equal(p.length,10);assert.equal(n,4);
});
test('persistable cache uses only high-confidence non-P2P results, no further provider calls on hit',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async()=>result({r:[[0,1,'Food order','Swiggy',0,96],[1,null,'Transfer sent',null,1,99],[2,5,'Utility bill',null,0,79]]}));
  const map=new Map();
  const cache={read:async()=>map,write:async(entries)=>{for(const [key,entry] of entries)map.set(key,entry);}};
  const rows=['SWIGGY','ZELLE JOHN DOE','VODAFONE'].map(rawNarration=>({direction:'debit',rawNarration}));
  const p=await createStatementWorkersAi(environment).classifyTransactions(rows,undefined,{cache});
  assert.equal(p.length,3);assert.equal(map.size,1);
  const hit=await createStatementWorkersAi(environment).classifyTransactions([rows[0]],undefined,{cache});
  assert.equal(hit[0].category,'Food & Dining');assert.equal(fetch.mock.callCount(),1);
});
test('legacy JSON object wrappers and four-field results are accepted',async context=>{
  context.mock.method(globalThis,'fetch',async()=>result({items:[[0,'Groceries','ZEPTO','Grocery purchase']]}));
  const proposal=await createStatementWorkersAi(environment).suggestMerchantCategories([{direction:'debit',merchant:'ZEPTO MARKETPLACE',original:'PRCR/ZEPTO MARKETPLACE/123456789012',rail:'card'}]);
  assert.deepEqual(proposal,[{index:0,category:'Groceries',evidence:'ZEPTO',title:'Grocery purchase'}]);
});
test('locally matched adjustments are not sent to the model and receive a neutral review title',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const inputs=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(inputs,[[0,'d','SWIGGY']]);
    return result({r:[[0,1,'Swiggy','Swiggy',0,90]]});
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

test('Gemma resolves merchant-only UPI and memo-based purposes while preserving row identity',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.match(url,/(?:gpt-oss-120b|llama-3\.3-70b-instruct-fp8-fast)$/);
    const inputs=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(inputs,[[0,'d','UPI merchant: Zepto'],[1,'d','UPI explicit memo: Rent'],[2,'d','UPI explicit memo: Education fees']]);
    assert.doesNotMatch(JSON.stringify(inputs),/@|123456789|SYNTHETIC PERSON|person|fees@sbi/i);
    return result({r:[[0,0,'Zepto','Zepto',0,96],[1,12,'Rent payment',null,0,95],[2,8,'Education fees',null,0,95]]});
  });
  const rows=[
    {direction:'debit',rawNarration:'UPI/123456789012/21:55:27/UPI/zeptoonline@ybl/UPI'},
    {direction:'debit',rawNarration:'UPI/DR/123456789013/SYNTHETIC PERSON/HDFC/person@okaxis/Oct Rent'},
    {direction:'debit',rawNarration:'UPI/DR/123456789014/COLLEGE/fees@sbi/Semester 4 Fees'},
    {direction:'credit',rawNarration:'UPI/123456789015/08:31:43/UPI/poweraccess.paytm3@'},
  ];
  const proposals=await createStatementWorkersAi(environment).classifyTransactions(rows);
  assert.equal(fetch.mock.callCount(),1);
  assert.deepEqual(proposals.map(p=>[p.index,p.category,p.title]),[[0,'Groceries','Zepto'],[1,'Housing','Rent payment'],[2,'Education','Education fees']]);
});
test('Gemma preserves a separate, exact statement-period brought-forward label',async context=>{
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    assert.match(JSON.stringify(JSON.parse(init.body).messages),/brought_forward_balance/);
    return result({currency:'CLF',opening_balance:null,closing_balance:'0.0001',brought_forward_balance:'0.0000',rows:[{date:'2026-11-01',narration:'Deposit',amount:'0.0001',balance:'0.0001'}]});
  });
  const page=await createStatementVision(environment).extractPage(image);
  assert.equal(page.openingBalance,null);
  assert.equal(page.broughtForwardBalance,'0.0000');
  assert.equal(page.closingBalance,'0.0001');
});

test('an unfamiliar commercial VPA hint gets a review-only AI suggestion and is never cached',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const inputs=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(inputs,[[0,'d','UPI unverified merchant hint: examplemarketplace']]);
    return result({r:[[0,2,'Example Marketplace','Example Marketplace',0,99]]});
  });
  const cache={read:async keys=>{assert.deepEqual(keys,[]);return new Map()},write:async()=>assert.fail('uncertain VPA hints must not be cached')};
  const rows=[{direction:'debit',rawNarration:'UPI/123456789012/21:55:27/UPI/examplemarketplace@ybl/UPI'}];
  const [proposal]=await createStatementWorkersAi(environment).classifyTransactions(rows,undefined,{cache});
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(proposal.category,'Shopping');
  assert.equal(proposal.confidence,.84);
  assert.equal(proposal.needsReview,true);
});

test('Gemma extraction keeps every valid transaction when optional balances are wrong, malformed or contradictory',async context=>{
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const content=JSON.stringify(JSON.parse(init.body).messages);
    assert.match(content,/NOT a reason to omit or reject/);
    assert.match(content,/source page 2 of 3/);
    return result({currency:'CLF',opening_balance:'0',closing_balance:'999999.99',rows:[
      {date:'2026-11-05',narration:'Synthetic deposit',amount:'10.0001',balance:'bad balance'},
      {date:'2026-11-03',narration:'Synthetic payment',amount:'-5.0001',balance:'500.00',running_balance:'n/a'},
      {date:'2026-11-04',narration:'Synthetic fee',amount:'-1.00',balance:'10.0001',runningBalance:'11.0001'},
      ['2026-11-01','Synthetic credit','5.00','1000.00'],
      ['2026-11-02','Synthetic debit','-8.00','99999.99']
    ]});
  });
  const page=await createStatementVision(environment).extractPage(image,undefined,'',{pageNumber:2,pageCount:3});
  assert.deepEqual(page.rows.map(r=>[r[0],r[2],r[3]]),[
    ['2026-11-05','10.0001',null],['2026-11-03','-5.0001',null],
    ['2026-11-04','-1.00',null],['2026-11-01','5.00','1000.00'],['2026-11-02','-8.00','99999.99']
  ]);
  assert.equal(page.openingBalance,'0');
  assert.equal(page.closingBalance,'999999.99');
  assert.equal(page.coverage,'transactions');
  assert.deepEqual(parseVisionRows('[["2026-11-01","Synthetic debit","unreadable","100"]]'),[['2026-11-01','Synthetic debit',null,'100']]);
});


test('statement summary uses both endpoint pages and no narrations; interprets reverse statement without ledger math',async context=>{
  const fetch=context.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body), input=JSON.parse(body.messages[1].content);
    assert.equal(body.store,false);
    assert.match(url,/gemma-4-26b-a4b-it$/);
    assert.deepEqual(input.first_page.page_balances,[['C/F','99.1234']]);
    assert.deepEqual(input.last_page.page_balances,[['B/F','0.0000']]);
    assert.doesNotMatch(JSON.stringify(input),/PRIVATE_NARRATION|PRIVATE_REFERENCE/);
    assert.equal(input.first_rows[0][2],'1.1234');
    return result({currency:'CLF',order:'desc',opening_balance:'0.0000',closing_balance:'99.1234'});
  });
  const vision=createStatementVision(environment);
  const row={date:'2026-11-21',direction:'credit',amount:'1.1234',balance:'999.0000',currency:'CLF',description:'PRIVATE_NARRATION',reference:'PRIVATE_REFERENCE'};
  const summary=await vision.resolveStatementSummary({pageCount:5,firstPage:{pageBalances:[['C/F','99.1234']]},lastPage:{pageBalances:[['B/F','0.0000']]},firstRows:[row],lastRows:[row]});
  assert.deepEqual(summary,{currency:'CLF',order:'desc',openingBalance:'0.0000',closingBalance:'99.1234'});
  assert.equal(fetch.mock.callCount(),1);
});

test('optional summary falls back on rate limit and ignores unsupported fields',async context=>{
  let n=0;
  context.mock.method(globalThis,'fetch',async(url)=>{
    if(++n===1)return new Response(null,{status:429});
    assert.match(url,/gemma-4-26b-a4b-it$/);
    return result({currency:'invalid',order:'maybe',opening_balance:'n/a',closing_balance:'0.0000'});
  });
  const summary=await createStatementVision(environment).resolveStatementSummary({pageCount:1,firstPage:{},lastPage:{},firstRows:[],lastRows:[]});
  assert.deepEqual(summary,{currency:null,order:null,openingBalance:null,closingBalance:'0.0000'});
});

test('contextual AI classifies all sixty eligible ordered patterns using actual catalogue and minimized alphanumeric slugs',async context=>{
  const catalogue=[{id:7,name:'Shopping',kind:'expense'},{id:11,name:'New system category',kind:'transfer'}];
  const names=Array.from({length:58},(_,i)=>'shop'+String.fromCharCode(65+Math.floor(i/26),65+i%26));
  const rows=[{direction:'debit',rawNarration:'zomatoonlineord3847'},{direction:'debit',rawNarration:'UPI/CR/123456789012/UPI/zeptoonline@ybl/UPI'},...names.map(rawNarration=>({direction:'debit',rawNarration}))];
  const sentInputs=[];
  const fetch=context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const body=JSON.parse(init.body),inputs=JSON.parse(body.messages[1].content);
    assert.ok(inputs.length>0&&inputs.length<=50);
    assert.match(body.messages[0].content,/11:New system category/);
    sentInputs.push(...inputs);
    if(sentInputs.length<=50){
      assert.equal(inputs[0][2],'zomatoonlineord');
      assert.equal(inputs[1][2],'UPI merchant: Zepto');
    }
    assert.doesNotMatch(JSON.stringify(inputs),/3847|123456789012|@/);
    return result({r:inputs.map(([id])=>[id,11,sentInputs.length<=50&&id===0?'Zomato Order':'Merchant Payment',null,0,96])});
  });
  const proposals=await createStatementWorkersAi(environment).classifyTransactions(rows,undefined,{contextual:true,catalogue});
  assert.equal(fetch.mock.callCount(),2);
  assert.equal(sentInputs.length,60);
  assert.equal(proposals.length,60);
  assert.equal(proposals[0].title,'Zomato Order');
  assert.equal(proposals[0].category,'New system category');
});

test('contextual public merchant local parts are minimized before AI and personal handles never leave the worker',async context=>{
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const inputs=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(inputs,[[0,'d','UPI merchant: Zerodha Broking'],[1,'d','UPI merchant: Zomato'],[2,'d','UPI [HANDLE]']]);
    return result({r:[[0,26,'Zerodha Broking',null,0,96],[1,1,'Zomato Order',null,0,96],[2,2,'Unknown shopping',null,0,99]]});
  });
  const rows=['UPI/123456789012/UPI/zerodhabrokingsignu@ybl/UPI','UPI/123456789013/UPI/zomatoonlineord3847@ybl/UPI','UPI/123456789014/UPI/synthetic.private@ybl/UPI'].map(rawNarration=>({direction:'debit',rawNarration}));
  const results=await createStatementWorkersAi(environment).classifyTransactions(rows,undefined,{contextual:true});
  assert.deepEqual(results.map(r=>[r.index,r.category,r.title]),[[0,'Investments','Zerodha Broking'],[1,'Food & Dining','Zomato Order']]);
});

test('batch-local aliases retain repeated-reference context without sending references or trusting opaque predictions',async context=>{
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const input=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(input,[[0,'c','CRA / ADJ | opaque tokens: T1'],[1,'d','UPI [HANDLE] | opaque tokens: T1']]);
    assert.doesNotMatch(JSON.stringify(input),/123456789012|privatehandle|@/);
    return result({r:[[0,25,'Possible Adjustment',null,0,91],[1,2,'Unsupported Shop',null,0,99]]});
  });
  const cache={read:async()=>assert.fail('ordered context must not be skipped by a cache hit'),write:async()=>assert.fail('context tokens are not cacheable')};
  const rows=[{direction:'credit',rawNarration:'CRA/123456789012/ADJ'},{direction:'debit',rawNarration:'UPI/123456789012/privatehandle@ybl'}];
  const proposals=await createStatementWorkersAi(environment).classifyTransactions(rows,undefined,{contextual:true,cache});
  assert.deepEqual(proposals.map(p=>[p.index,p.title]),[[0,'Possible Adjustment']]);
});


test('ordered contextual mode keeps duplicate narrations, masked rows and repeated private handle equality without replay or cache',async context=>{
  const rows=[
    {direction:'debit',rawNarration:'REPEATED SERVICE'},
    {direction:'debit',rawNarration:'UPI/123456789012/synthetic.private@ybl'},
    {direction:'credit',rawNarration:'123456789012'},
    {direction:'debit',rawNarration:'REPEATED SERVICE'},
    {direction:'debit',rawNarration:'UPI/123456789013/synthetic.private@ybl'},
  ];
  const fetch=context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const input=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(input.map(r=>r[0]),[0,1,2,3,4]);
    assert.equal(input[0][2],input[3][2]);
    assert.match(input[1][2],/UPI \[HANDLE\].*T1.*T2/);
    assert.match(input[2][2],/\[REDACTED\].*T1/);
    assert.match(input[4][2],/UPI \[HANDLE\].*T2/);
    assert.doesNotMatch(JSON.stringify(input),/synthetic.private|@|123456789012|123456789013/);
    return result({r:[[0,15,'Professional Services',null,0,95],[1,12,'Unverified Rent',null,0,98],[2,25,'Claimed Refund',null,0,99],[3,6,'Recurring Subscription',null,0,94],[4,12,'Unverified Rent',null,0,98]]});
  });
  const cache={read:async()=>assert.fail('full context must be sent'),write:async()=>assert.fail('context-dependent classifications must not be reused')};
  const proposals=await createStatementWorkersAi(environment).classifyTransactions(rows,undefined,{contextual:true,cache});
  assert.equal(fetch.mock.callCount(),1);
  assert.deepEqual(proposals.map(p=>[p.index,p.category]),[[0,'Professional Services'],[3,'Subscriptions']]);
});

test('definitively malformed summary wrapper and truncation fall back on extraction account',async context=>{
  for(const primary of [result({items:[]}),result({},'length')]){
    let calls=0;
    context.mock.method(globalThis,'fetch',async(url)=>{
      assert.match(url,/accounts\/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
      return ++calls===1?primary:result({currency:'USD',order:'desc',opening_balance:'0',closing_balance:'123.4567'});
    });
    const summary=await createStatementVision(environment).resolveStatementSummary({pageCount:1,firstPage:{},lastPage:{},firstRows:[],lastRows:[]});
    assert.deepEqual(summary,{currency:'USD',order:'desc',openingBalance:'0',closingBalance:'123.4567'});
    assert.equal(calls,2);
    context.mock.restoreAll();
  }
});


test('contextual UPI understanding preserves unfamiliar source memos without exposing the payee or handle',async context=>{
  const row={direction:'debit',rawNarration:'UPI/DR/123456789012/SYNTHETIC PERSON/HDFC/private.identifier@ybl/Parking'};
  context.mock.method(globalThis,'fetch',async(_url,init)=>{
    const input=JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.deepEqual(input,[[0,'d','UPI [HANDLE] | source memo: Parking']]);
    assert.doesNotMatch(JSON.stringify(input),/SYNTHETIC PERSON|private.identifier|123456789012|@/);
    return result({r:[[0,4,'Parking Fee',null,0,96]]});
  });
  const [proposal]=await createStatementWorkersAi(environment).classifyTransactions([row],undefined,{contextual:true});
  assert.equal(proposal.category,'Transport');
  assert.equal(proposal.title,'Parking Fee');
});

test('text grid transport and model extraction use no local interpretation or balance gate',async context=>{
 const {gridPages}=await import('../lib/processing/grid-pages.mjs');
 const records=Array.from({length:123},(_,i)=>['source '+i,'unusual amount','999.99']);
 const pages=gridPages({kind:'xlsx',records});
 assert.equal(pages.length,3);
 assert.deepEqual(pages.flatMap(page=>page.grid.records),records);
 assert.equal(pages[1].grid.startRecord,61);
 assert.deepEqual(pages[1].grid.previousRecords,records.slice(57,60));
 assert.deepEqual(pages[1].grid.firstRecords,records.slice(0,8));
 assert.throws(()=>gridPages({kind:'csv',records:['x'.repeat(40000)]}),/statement_grid_record_too_large/);
 assert.throws(()=>gridPages({kind:'xlsx',records},1),/statement_page_limit/);
 const fetch=context.mock.method(globalThis,'fetch',async(_url,init)=>{
   const body=JSON.parse(init.body);
   assert.equal(body.store,false);
   assert.ok(body.messages.every(message=>typeof message.content==='string'));
   assert.match(body.messages[0].content,/context only/);
   assert.match(body.messages[0].content,/Never derive debit or credit/);
   assert.deepEqual(JSON.parse(body.messages[1].content),{pageNumber:2,pageCount:3,...pages[1].grid});
   return result({currency:'INR',opening_balance:'3.00',closing_balance:'999.99',rows:[
      {date:'2026-11-20',narration:'Synthetic payment',amount:'2.1234 DR',balance:'5.00'},
      {date:null,narration:'Unclear',amount:null,balance:null}
   ]});
 });
 const value=await createStatementVision(environment).extractGrid(pages[1].grid,undefined,{pageNumber:2,pageCount:3});
 assert.equal(fetch.mock.callCount(),1);
 assert.deepEqual(value.rows,[['2026-11-20','Synthetic payment','-2.1234','5.00'],[null,'Unclear',null,null]]);
 assert.equal(value.closingBalance,'999.99');
});

test('retries transient 429 honoring Retry-After <= 8s and reports safe metadata without PII', async context => {
  const sleeps = [];
  const usages = [];
  let calls = 0;
  const fetch = context.mock.method(globalThis, 'fetch', async (url) => {
    calls++;
    assert.match(url, /@cf\/meta\/llama-3\.3-70b-instruct-fp8-fast$/);
    if (calls === 1) {
      return new Response(
        JSON.stringify({ success: false, errors: [{ code: 3040, message: 'Rate limit exceeded for secret narration foo@bar.com' }] }),
        { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '3' } },
      );
    }
    return Response.json({
      success: true,
      result: {
        usage: { prompt_tokens: 1000, completion_tokens: 200 },
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ items: [{ index: 0, clean_description: 'UPI Payment To Acme', merchant_name: 'Acme', category_slug: 'groceries', payment_rail: 'upi', purpose_context: null, transaction_intent: 'Merchant Purchase', confidence: 0.92, needs_review: false, review_reason: null }] }) } }],
      },
    });
  });
  const [proposal] = await createStatementWorkersAi(environment).classifyTransactions(
    [{ direction: 'debit', rawNarration: 'UPI/ACME STORE', workspaceType: 'personal', amount: '100.00', currency: 'INR' }],
    undefined,
    {
      contextual: true,
      sleep: async (ms) => { sleeps.push(ms); },
      onUsage: async (neurons) => { usages.push(neurons); },
    },
  );
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(sleeps, [3000]);
  assert.equal(usages.length, 1);
  assert.ok(usages[0] > 0);
  assert.equal(proposal.category, 'Groceries');
});

test('daily-quota 429 fails immediately without retrying or hitting fallback, with safe errorDetail', async context => {
  const sleeps = [];
  const warnings = [];
  context.mock.method(console, 'warn', (tag, payload) => { warnings.push({ tag, payload }); });
  const fetch = context.mock.method(globalThis, 'fetch', async () => new Response(
    JSON.stringify({ success: false, errors: [{ code: 4006, message: 'You have used up your daily free allocation of 10,000 neurons for PRIVATE_NARRATION' }] }),
    { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '120' } },
  ));
  let caught;
  try {
    await createStatementWorkersAi(environment).classifyTransactions(
      [{ direction: 'debit', rawNarration: 'UPI/PRIVATE_NARRATION', workspaceType: 'personal' }],
      undefined,
      { contextual: true, sleep: async (ms) => { sleeps.push(ms); } },
    );
  } catch (err) {
    caught = err;
  }
  assert.equal(fetch.mock.callCount(), 1, 'must not retry or hammer fallback on daily quota exhaustion');
  assert.deepEqual(sleeps, []);
  assert.equal(caught.message, 'provider_rate_limited');
  assert.equal(caught.httpStatus, 429);
  assert.equal(caught.cfCode, 4006);
  assert.equal(caught.retryAfterSeconds, 120);
  assert.equal(caught.isDailyQuota, true);
  assert.equal(caught.cause, 'cf_code:4006/reason:quota_daily/retry_after:120s');
  assert.match(caught.cause, /^[a-z0-9_.:/=-]{1,120}$/i);
  assert.doesNotMatch(caught.cause, /PRIVATE_NARRATION/i);
  assert.equal(warnings[0]?.tag, 'semantic_provider_quota_exhausted');
});

test('logs safe primary fallback warning when primary fails with 400 param error and fallback succeeds', async context => {
  const warnings = [];
  context.mock.method(console, 'warn', (tag, payload) => { warnings.push({ tag, payload }); });
  const fetch = context.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/@cf/meta/llama-3.3-70b-instruct-fp8-fast')) {
      return new Response(
        JSON.stringify({ success: false, errors: [{ code: 5006, message: 'Unsupported parameter chat_template_kwargs PRIVATE_TEXT' }] }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return Response.json({
      success: true,
      result: {
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ items: [{ index: 0, clean_description: 'Card Payment To Coffee Shop', merchant_name: 'Coffee Shop', category_slug: 'food-and-dining', payment_rail: 'card', purpose_context: null, transaction_intent: 'Merchant Purchase', confidence: 0.9, needs_review: false, review_reason: null }] }) } }],
      },
    });
  });
  const [proposal] = await createStatementWorkersAi(environment).classifyTransactions(
    [{ direction: 'debit', rawNarration: 'POS COFFEE SHOP PRIVATE_TEXT', workspaceType: 'personal' }],
    undefined,
    { contextual: true },
  );
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(proposal.model, '@cf/meta/llama-3.1-8b-instruct-fp8-fast');
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].tag, 'semantic_primary_model_fallback');
  assert.equal(warnings[0].payload.httpStatus, 400);
  assert.equal(warnings[0].payload.cfCode, 5006);
  assert.equal(warnings[0].payload.errorDetail, 'cf_code:5006/reason:param_error');
  assert.doesNotMatch(JSON.stringify(warnings[0]), /PRIVATE_TEXT/i);
});
