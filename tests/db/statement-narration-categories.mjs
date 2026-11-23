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
    create table transactions (
      id int generated always as identity primary key, document_id uuid, workspace_id uuid,
      processing_version text default 'bankverto-groq-v1', transaction_date date default '2026-11-01',
      merchant_raw text, description text, direction text, category_id uuid, category_source text,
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
  await db.exec(await readFile(new URL('../../database/supabase/migrations/20261123191500_evidence_led_merchant_category_suggestions.sql',import.meta.url),'utf8'));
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
  console.log('PASS explicit purpose, direction, ambiguity, original narration, existing review and manual edits');
} finally {
  await db.close();
}
