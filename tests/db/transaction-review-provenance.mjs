import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try {
  await db.exec(`
    create role anon;create role authenticated;create role service_role;
    create table transactions(id int primary key, review_required boolean not null default false,category_review_required boolean not null default false,category_id uuid);
    create function public.keep_uncategorized_transactions_under_review() returns trigger language plpgsql as $$ begin if new.category_review_required then new.review_required:=true; end if;return new;end $$;
    create trigger zz_require_category_before_review before insert or update of review_required,category_id,category_review_required on public.transactions for each row execute function public.keep_uncategorized_transactions_under_review();
    insert into transactions(id,review_required,category_review_required) values(1,true,true),(2,false,true),(3,false,false);
  `);
  // Test the actual provenance DDL in isolation. Existing RPC bodies require the
  // full Bankverto schema and are separately covered by the full database suite.
  const sql=readFileSync('database/supabase/migrations/20261125160149_transaction_review_provenance.sql','utf8');
  const marker=sql.indexOf('CREATE OR REPLACE FUNCTION public.update_transaction_review');
  assert.ok(marker>0);
  await db.exec(sql.slice(0,marker));
  const state=async id=>(await db.query('select review_required,category_review_required,non_category_review_required from transactions where id=$1',[id])).rows[0];
  const expect=async(id,review,category,independent)=>assert.deepEqual(await state(id),{review_required:review,category_review_required:category,non_category_review_required:independent});
  await db.exec('update transactions set category_review_required=false where id in (1,2,3)');
  await expect(1,true,false,null);await expect(2,true,false,null);await expect(3,false,false,null);
  await db.exec('insert into transactions(id,review_required,category_review_required) values(4,false,true),(5,true,true),(6,false,true),(7,false,true),(8,false,false)');
  await expect(4,true,true,false);await expect(5,true,true,true);
  await db.exec('update transactions set category_review_required=false where id in (4,5)');
  await expect(4,false,false,false);await expect(5,true,false,true);
  // Same-value explicit flagging is a real manual request even when aggregate is true.
  await db.exec('update transactions set review_required=true where id=6;update transactions set category_review_required=false where id=6');
  await expect(6,true,false,true);
  // Clearing a manual review cannot bypass an outstanding category review.
  await db.exec('update transactions set review_required=false where id=7');
  await expect(7,true,true,false);
  await db.exec('update transactions set category_review_required=false where id=7');
  await expect(7,false,false,false);
  await db.exec('update transactions set category_review_required=true where id=8');
  await expect(8,true,true,false);
  await db.exec('update transactions set category_review_required=false where id=8');
  await expect(8,false,false,false);
  await db.exec('update transactions set review_required=false where id=1');
  await expect(1,false,false,false);
  console.log('PASS independent review provenance: legacy preservation, category-only clearance, explicit same-value flags, repeated review cycles');
}finally{await db.close();}
