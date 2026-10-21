import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
 await db.exec(`create table public.transactions(
  merchant_name_source text,category_source text,
  amount numeric not null check(amount>0),
  confidence numeric check(confidence between 0 and 1),
  constraint transactions_merchant_name_source_check check(merchant_name_source in ('statement_evidence','manual')),
  constraint transactions_category_source_check check(category_source in ('ai','manual'))
 ); insert into public.transactions values('statement_evidence','ai',15.75,0.9);`);
 await assert.rejects(db.query("insert into public.transactions values('workspace_rule','workspace_rule',15.75,1)"));
 await db.exec(await fs.readFile('supabase/migrations/20261021143000_allow_workspace_rule_provenance.sql','utf8'));
 await db.query("insert into public.transactions values('workspace_rule','workspace_rule',15.75,1)");
 for(const [merchant,category] of [['ai_humanized','document_linkage'],['merchant_memory','merchant_memory'],['manual','manual']])
  await db.query('insert into public.transactions values($1,$2,100.25,1)',[merchant,category]);
 await assert.rejects(db.query("insert into public.transactions values('unknown_source','ai',1,1)"));
 await assert.rejects(db.query("insert into public.transactions values('manual','unknown_source',1,1)"));
 await assert.rejects(db.query("insert into public.transactions values('workspace_rule','workspace_rule',-1,1)"));
 await assert.rejects(db.query("insert into public.transactions values('workspace_rule','workspace_rule',1,2)"));
 assert.equal((await db.query('select amount::text from public.transactions limit 1')).rows[0].amount,'15.75');
 console.log('PASS actual Postgres rule provenance, legacy sources, invalid sources and financial constraints');
}finally{await db.close();}
