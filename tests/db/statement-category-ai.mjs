import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const w1='11111111-1111-4111-8111-000000000001';
const w2='11111111-1111-4111-8111-000000000002';
const d1='11111111-1111-4111-8111-000000000010';
const d2='11111111-1111-4111-8111-000000000020';
const migration='database/supabase/migrations/20261124051910_source_evidenced_ai_category_suggestions.sql';
try {
  await db.exec([
    'create role anon;create role authenticated;create role service_role;',
    'create table documents(id uuid primary key,workspace_id uuid,status text,source_sha256 text,extracted_at timestamptz);',
    'create table processing_jobs(id uuid,document_id uuid,workspace_id uuid,status text,completed_at timestamptz);',
    'create table workspaces(id uuid,workspace_type text);',
    'create table categories(id uuid default gen_random_uuid(),workspace_id uuid,name text,kind text);',
    'create table transactions(id uuid default gen_random_uuid(),document_id uuid,workspace_id uuid,statement_sequence integer,merchant_raw text,description text,direction text,processing_version text,category_id uuid,category_source text,category_confidence numeric,category_review_required boolean,category_rationale text,review_required boolean,ai_provider text,ai_model text,transaction_label text,manual_description text);',
    'create function public.assert_financial_document_unlocked(uuid) returns void language plpgsql as $$ begin end $$;',
  ].join('\n'));
  await db.query('insert into workspaces values($1,$2),($3,$4)',[w1,'personal',w2,'ca']);
  await db.exec("insert into categories(name,kind) values ('Groceries','expense'),('Shopping','expense'),('Income','income');");
  await db.query("insert into documents values($1,$2,'completed',$3,now()),($4,$5,'completed',$6,now())",[d1,w1,'a'.repeat(64),d2,w2,'b'.repeat(64)]);
  await db.query("insert into processing_jobs select gen_random_uuid(),id,workspace_id,'completed',extracted_at from documents");
  await db.query("insert into transactions(document_id,workspace_id,statement_sequence,merchant_raw,description,direction,processing_version,category_review_required,review_required) values($1,$2,1,'PRCR/NEW MARKETPLACE/123','PRCR/NEW MARKETPLACE/123','debit','bankverto-groq-v1',true,true),($1,$2,2,'PRCR/OTHER STORE/101','PRCR/OTHER STORE/101','debit','bankverto-groq-v1',true,true),($1,$2,2,'PRCR/OTHER STORE/102','PRCR/OTHER STORE/102','debit','bankverto-groq-v1',true,true),($3,$4,1,'PRCR/NEW MARKETPLACE/123','PRCR/NEW MARKETPLACE/123','debit','bankverto-groq-v1',true,true)",[d1,w1,d2,w2]);
  await db.exec(readFileSync(migration,'utf8'));
  await db.exec(readFileSync('database/supabase/migrations/20261125140258_semantic_category_enrichment.sql','utf8'));
  for(const role of ['anon','authenticated','service_role']){
    const allowed=(await db.query("select has_function_privilege($1,'public.save_statement_category_suggestions(uuid,text,jsonb)','execute') as allowed",[role])).rows[0].allowed;
    assert.equal(allowed,role==='service_role');
  }
  const rows=(await db.query('select public.claim_statement_category_candidates($1,0) as result',[d1])).rows[0].result.rows;
  assert.deepEqual(rows.map(row=>row.statement_sequence),[1,2,2]);
  const begin='select public.begin_statement_category_ai_attempt($1,$2) as acquired';
  assert.equal((await db.query(begin,[d1,'a'.repeat(64)])).rows[0].acquired,true);
  assert.equal((await db.query(begin,[d1,'a'.repeat(64)])).rows[0].acquired,false);
  const save='select public.save_statement_category_suggestions($1,$2,$3::jsonb) as saved';
  const propose=async items=>(await db.query(save,[d1,'a'.repeat(64),JSON.stringify(items)])).rows[0].saved;
  assert.equal(await propose([{sequence:1,category:'Groceries',evidence:'NEW MARKETPLACE'}]),1);
  assert.equal(await propose([{sequence:1,category:'Shopping',evidence:'NEW MARKETPLACE'}]),0);
  assert.equal(await propose([{sequence:2,category:'Shopping',evidence:'OTHER STORE'}]),0);
  assert.equal(await propose([{sequence:2,category:'Income',evidence:'OTHER STORE'}]),0);
  assert.equal(await propose([{sequence:2,category:'Shopping',evidence:'NOT PRINTED'}]),0);
  const saved=(await db.query('select category_source,category_review_required,review_required from transactions where document_id=$1 and statement_sequence=1',[d1])).rows[0];
  assert.deepEqual(saved,{category_source:'ai',category_review_required:true,review_required:true});
  const isolation=(await db.query('select count(*)::int n from transactions where document_id=$1 and category_source is not null',[d2])).rows[0].n;
  assert.equal(isolation,0);
  for(const [doc,workspace,hash] of [[d1,w1,'a'.repeat(64)],[d2,w2,'b'.repeat(64)]]){
    await db.query("insert into transactions(document_id,workspace_id,statement_sequence,merchant_raw,description,direction,processing_version,category_review_required,review_required) values($1,$2,3,'123456789012:Int.Pd:01-11-2025','original','credit','bankverto-groq-v1',true,true)",[doc,workspace]);
    assert.equal((await db.query(save,[doc,hash,JSON.stringify([{sequence:3,category:'Interest Income',evidence:'Int.Pd',title:'Savings interest credited',confidence:0.92}])])).rows[0].saved,1);
    const actual=(await db.query('select category_review_required,review_required,description,transaction_label,category_confidence from transactions where document_id=$1 and statement_sequence=3',[doc])).rows[0];
    assert.equal(actual.category_review_required,workspace===w2);
    assert.equal(actual.review_required,true);
    assert.equal(actual.description,'original');
    assert.equal(actual.transaction_label,'Savings interest credited');
    assert.equal(Number(actual.category_confidence),0.92);
  }
  assert.equal((await db.query("select count(*)::int n from categories where name='Credit Card Payments' and kind='transfer'")).rows[0].n,1);
  console.log('PASS AI category idempotency, validated source evidence, per-workspace isolation and unique positions');
} finally {await db.close();}
