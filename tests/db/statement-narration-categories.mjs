import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table categories (id uuid primary key default gen_random_uuid(), workspace_id uuid, name text, kind text);
    create table documents (id uuid primary key, workspace_id uuid, status text, financial_account_id uuid);
    create table document_review_signoffs (document_id uuid, reopened_at timestamptz);
    create table review_periods (workspace_id uuid, reopened_at timestamptz, period_start date, period_end date, financial_account_id uuid, client_id uuid);
    create table client_documents (document_id uuid, client_id uuid);
    create table workspaces (id uuid primary key,workspace_type text);
    create table merchant_memory (
      id uuid default gen_random_uuid(),workspace_id uuid,merchant_key text,
      canonical_name text,category_id uuid,updated_at timestamptz default now()
    );
    create table ca_rules (
      id uuid default gen_random_uuid(),workspace_id uuid,pattern text,
      merchant_name text,category_id uuid,enabled boolean default true
    );
    insert into workspaces values
      ('00000000-0000-0000-0000-000000000010','personal'),
      ('00000000-0000-0000-0000-000000000020','ca');
    create table transactions (
      id int generated always as identity primary key, document_id uuid, workspace_id uuid,
      processing_version text default 'bankverto-groq-v1', transaction_date date default '2026-11-01',
      merchant_raw text, merchant_name text, merchant_name_source text, merchant_name_confidence numeric,
      merchant_name_incomplete boolean default false, description text, direction text, category_id uuid, category_source text,
      category_rationale text, category_confidence numeric, review_required boolean default true, category_review_required boolean default true
    );
    insert into categories (name, kind) values ('Income','income'), ('Utilities','expense'), ('Refunds & Reversals','transfer');
    insert into documents values
      ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000010','completed',null),
      ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000020','completed',null);
    insert into document_review_signoffs values ('00000000-0000-0000-0000-000000000002',null);
    insert into transactions (document_id, workspace_id, merchant_raw, direction)
      select id, workspace_id, 'SALARY CREDIT', 'credit' from documents order by id;
    insert into transactions (document_id, workspace_id, merchant_raw, direction, category_source)
      select id, workspace_id, 'SALARY CREDIT', 'credit', 'manual' from documents where right(id::text,1)='1';
  `);
  await db.exec(await readFile(new URL('../../database/supabase/migrations/20261122173116_statement_narration_categories.sql', import.meta.url), 'utf8'));
  const readRows = async () => (await db.query(`
    select t.merchant_raw, c.name, t.category_source, t.category_review_required
    from transactions t left join categories c on c.id=t.category_id order by t.id
  `)).rows;
  const initial = await readRows();
  assert.deepEqual(initial.map(row => [row.name, row.category_source]), [
    ['Income', 'deterministic_event'], [null, null], [null, 'manual'],
  ]);
  await db.exec(`
    insert into transactions (merchant_raw, direction, processing_version) values
      ('ELECTRICITY/BILL PAYMENT', 'debit', 'bankverto-native-v1'),
      ('CARD REFUND', 'credit', 'bankverto-groq-v1'),
      ('ELECTRICITY BILL PAYMENT REVERSED', 'debit', 'bankverto-groq-v1'),
      ('UPI/123456789012/DR/ANY PERSON', 'debit', 'bankverto-groq-v1'),
      ('SALARY CREDIT', 'debit', 'bankverto-groq-v1'),
      ('SALARY CREDIT', 'credit', 'unknown-importer');
  `);
  const imported = (await readRows()).slice(3);
  assert.deepEqual(imported.map(row => row.name), ['Utilities', 'Refunds & Reversals', null, null, null, null]);
  assert(imported.every(row => row.category_review_required), 'suggestions retain the review requirement');
  assert.equal(imported[0].merchant_raw, 'ELECTRICITY/BILL PAYMENT');
  const {rows:[role]} = await db.query(`
    select has_function_privilege('authenticated','public.statement_narration_category(text,text)','execute') as can_call
  `);
  assert.equal(role.can_call, false);
  await db.exec(`
    insert into categories (name, kind) values
      ('Groceries','expense'),('Food & Dining','expense'),('Subscriptions','expense'),
      ('Transport','expense'),('Shopping','expense'),('Travel','expense');
  `);
  // A preexisting completed statement without a reviewed category must reopen
  // review if backfill supplies an evidence-led suggestion.
  await db.exec(`
    insert into transactions(document_id,workspace_id,merchant_raw,direction,review_required,category_review_required)
    values ('00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000010',
      'PRCR/ZEPTO MARKETPLACE P/560068','debit',false,false);
  `);
  await db.exec(await readFile(new URL('../../database/supabase/migrations/20261124051847_evidence_led_merchant_category_suggestions.sql',import.meta.url),'utf8'));
  const legacy=(await db.query(`
    select category_source,review_required,category_review_required
    from transactions where document_id='00000000-0000-0000-0000-000000000001'
      and merchant_raw='PRCR/ZEPTO MARKETPLACE P/560068'
    order by id desc limit 1
  `)).rows[0];
  assert.equal(legacy.category_source,'deterministic_merchant');
  assert.equal(legacy.category_review_required,true);
  assert.equal(legacy.review_required,true,'suggestion backfills must reopen transaction review');

  await db.exec(`
    insert into transactions (merchant_raw,direction,processing_version,review_required,category_review_required) values
      ('PRCR/ZEPTO MARKETPLACE P/560068','debit','bankverto-groq-v1',false,false),
      ('PRCR/NETFLIX/560068','debit','bankverto-groq-v1',false,false),
      ('UPI/123456789012/DR/RAHUL SHARMA','debit','bankverto-groq-v1',false,false),
      ('SALARY CREDIT','credit','bankverto-groq-v1',false,false),
      ('PRCR/ZEPTO MARKETPLACE P/560068','credit','bankverto-groq-v1',false,false),
      ('PRCR/ZEPTO MARKETPLACE P/560068 REFUND','debit','bankverto-groq-v1',false,false),
      ('UPI/412345678901/ZEPTO MARKETPLACE/773','debit','bankverto-groq-v1',false,false),
      ('UPI/412345678901/DR/NETFLIX/773','debit','bankverto-groq-v1',false,false),
      ('UPI/412345678901/DR/ZOMATO/773','debit','bankverto-groq-v1',false,false),
      ('UPI/412345678901/DR/SWIGGY/773','debit','bankverto-groq-v1',false,false),
      ('UPI/412345678901/DR/RAKESH SHARMA/773','debit','bankverto-groq-v1',false,false),
      ('UPI/412345678901/DR/ZEPTO REFUND/773','debit','bankverto-groq-v1',false,false);
  `);
  const classified=(await db.query(`
    select t.merchant_raw,t.direction,c.name,t.category_source,t.category_review_required
    from transactions t left join categories c on c.id=t.category_id
    order by t.id desc limit 12
  `)).rows.reverse();
  assert.deepEqual(classified.map(row=>[row.name,row.category_source]),[
    ['Groceries','deterministic_merchant'],['Subscriptions','deterministic_merchant'],
    [null,null],['Income','deterministic_event'],[null,null],[null,null],
    ['Groceries','deterministic_merchant'],['Subscriptions','deterministic_merchant'],
    ['Food & Dining','deterministic_merchant'],[null,null],[null,null],[null,null],
  ]);
  assert.equal(classified[0].category_review_required,true);
  assert.equal(classified[1].category_review_required,true);
  await db.exec(`
    insert into merchant_memory (workspace_id,merchant_key,canonical_name,category_id) values
      ('00000000-0000-0000-0000-000000000010','prcr/zepto marketplace p/560068','Zepto Express',
       (select id from categories where name='Groceries')),
      ('00000000-0000-0000-0000-000000000010','upi/412345678901/dr/rahul sharma','Rahul Sharma',null);
    insert into ca_rules (workspace_id,pattern,merchant_name,category_id) values
      ('00000000-0000-0000-0000-000000000020','NETFLIX','Netflix Billing',
       (select id from categories where name='Subscriptions')),
      ('00000000-0000-0000-0000-000000000020','PAYROLL','Payroll receipt',
       (select id from categories where name='Income'));
  `);
  await db.exec(`
    insert into transactions (workspace_id,merchant_raw,direction) values
      ('00000000-0000-0000-0000-000000000010','PRCR/ZEPTO MARKETPLACE P/560068','debit'),
      ('00000000-0000-0000-0000-000000000010','UPI/412345678901/DR/RAHUL SHARMA','debit'),
      ('00000000-0000-0000-0000-000000000020','CARD/NETFLIX/4012','debit'),
      ('00000000-0000-0000-0000-000000000020','PAYROLL PAYMENT RECEIVED','credit'),
      ('00000000-0000-0000-0000-000000000020','PRCR/ZEPTO MARKETPLACE P/560068','debit');
  `);
  const scoped = (await db.query(`
    select merchant_raw,merchant_name,merchant_name_source,category_source,
      category_review_required,c.name as category
    from transactions t left join categories c on c.id=t.category_id
    order by t.id desc limit 5
  `)).rows.reverse();
  assert.equal(scoped[0].merchant_name,'Zepto Express');
  assert.equal(scoped[0].merchant_name_source,'merchant_memory');
  assert.equal(scoped[0].category,'Groceries');
  assert.equal(scoped[0].category_source,'merchant_memory');
  assert.equal(scoped[0].category_review_required,false);
  assert.equal(scoped[1].category,null);
  assert.equal(scoped[1].category_source,'merchant_memory');
  assert.equal(scoped[1].category_review_required,true);
  assert.equal(scoped[2].merchant_name,'Netflix Billing');
  assert.equal(scoped[2].category_source,'workspace_rule');
  assert.equal(scoped[2].category_review_required,true);
  assert.equal(scoped[3].category,'Income');
  assert.equal(scoped[3].category_source,'workspace_rule');
  assert.equal(scoped[4].category_source,'deterministic_merchant','Personal corrections never bleed into CA workspaces');
  await db.exec(`
    insert into transactions (workspace_id,merchant_raw,direction) values
      ('00000000-0000-0000-0000-000000000010','PRCR/ZEPTO MARKETPLACE P/999999','debit'),
      ('00000000-0000-0000-0000-000000000010','UPI/412345678901/DR/ZEPTO MARKETPLACE/773','debit');
  `);
  const aliases=(await db.query(`
    select merchant_name,category_source from transactions order by id desc limit 2
  `)).rows;
  assert.deepEqual(aliases.map(row=>[row.merchant_name,row.category_source]),[
    ['Zepto Express','merchant_memory'],['Zepto Express','merchant_memory'],
  ],'saved merchant corrections apply across changing transaction references and commercial rails');
  await db.exec(`
    insert into ca_rules (workspace_id,pattern,merchant_name,category_id)
    values ('00000000-0000-0000-0000-000000000020','FLIX','Conflicting Netflix',(select id from categories where name='Shopping'));
    insert into transactions(workspace_id,merchant_raw,direction)
    values ('00000000-0000-0000-0000-000000000020','CARD/NETFLIX/4012','debit');
  `);
  const ambiguous = (await db.query('select category_id,category_rationale from transactions order by id desc limit 1')).rows[0];
  assert.equal(ambiguous.category_id,null);
  assert.match(ambiguous.category_rationale,/Multiple CA rules/);
  await db.exec(`
    insert into transactions (merchant_raw,direction,review_required,category_review_required)
    values ('PRCR/UNRECOGNIZED MERCHANT/504','debit',false,false);
  `);
  const pending = (await db.query('select id,review_required,category_review_required,category_id from transactions order by id desc limit 1')).rows[0];
  assert.equal(pending.category_id,null);
  assert.equal(pending.category_review_required,true);
  assert.equal(pending.review_required,true);
  await db.query('update transactions set review_required=false where id=$1',[pending.id]);
  assert.equal((await db.query('select review_required from transactions where id=$1',[pending.id])).rows[0].review_required,true,
    'direct writes cannot bypass required category review');
  await db.query(`
    update transactions set category_id=(select id from categories where name='Shopping'),
      category_review_required=false,review_required=false where id=$1
  `,[pending.id]);
  assert.equal((await db.query('select review_required from transactions where id=$1',[pending.id])).rows[0].review_required,false);
  await db.exec(`
    insert into transactions(merchant_raw,direction,category_id,category_review_required,review_required)
    values('PRCR/REVIEWABLE MERCHANT/999','debit',
      (select id from categories where name='Shopping'),true,false);
  `);
  const suggested=(await db.query('select id,review_required from transactions order by id desc limit 1')).rows[0];
  assert.equal(suggested.review_required,true,'populated but unconfirmed categories still require review');
  await db.query('update transactions set review_required=false where id=$1',[suggested.id]);
  assert.equal((await db.query('select review_required from transactions where id=$1',[suggested.id])).rows[0].review_required,true);
  await db.query('update transactions set category_review_required=false,review_required=false where id=$1',[suggested.id]);
  assert.equal((await db.query('select review_required from transactions where id=$1',[suggested.id])).rows[0].review_required,false);
  console.log('PASS explicit purpose, direction, ambiguity, original narration, existing review and manual edits');
} finally {
  await db.close();
}
