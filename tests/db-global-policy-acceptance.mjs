import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

const migrations=fs.readdirSync('database/supabase/migrations').filter(x=>x.endsWith('_global_policy_versions.sql'));
assert.equal(migrations.length,1);
const sql=fs.readFileSync('database/supabase/migrations/'+migrations[0],'utf8');
const db=new PGlite();
try{
 await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  grant execute on function auth.uid() to authenticated;
  create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
  create table public.legal_acceptances(user_id uuid,terms_version text,privacy_version text,adult_confirmed boolean,accepted_at timestamptz default now(),primary key(user_id,terms_version));
 `);
 const previousUser=randomUUID(),currentUser=randomUUID();
 await db.query(`insert into legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed,accepted_at) values($1,'2026-10-15','2026-10-15',true,'2026-10-20T10:00:00Z')`,[previousUser]);
 const before=await db.query('select * from legal_acceptances');
 await db.exec(sql);
 assert.deepEqual((await db.query('select * from legal_acceptances')).rows,before.rows,'a migration must never reinterpret or overwrite prior acceptance');
 await db.exec('create trigger record_consent after insert on auth.users for each row execute function record_signup_consent()');
 const metadata={terms_accepted:'true',terms_version:'2026-10-23',privacy_version:'2026-10-23',adult_confirmed:true};
 await db.query('insert into auth.users values($1,$2)',[currentUser,metadata]);
 const receipt=(await db.query('select * from legal_acceptances where user_id=$1',[currentUser])).rows[0];
 assert.equal(receipt.terms_version,'2026-10-23');assert.equal(receipt.privacy_version,'2026-10-23');assert.equal(receipt.adult_confirmed,true);
 for(const change of [{adult_confirmed:false},{adult_confirmed:null},{terms_accepted:false},{privacy_version:'2026-10-15'},{terms_version:'2026-10-13',privacy_version:'2026-10-13'}, {terms_version:null,privacy_version:null}]){
  const id=randomUUID();
  await assert.rejects(db.query('insert into auth.users values($1,$2)',[id,{...metadata,...change}]));
  assert.equal((await db.query('select * from auth.users where id=$1',[id])).rows.length,0,'rejected signup is atomic');
 }
 await db.exec('set role anon');
 await assert.rejects(db.query("select accept_current_legal_terms('2026-10-23','2026-10-23',true)"),/permission denied/);
 await db.exec('reset role;set role authenticated');
 await assert.rejects(db.query("select accept_current_legal_terms('2026-10-23','2026-10-23',true)"),/authentication_required/);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[previousUser]);
 await assert.rejects(db.query("select accept_current_legal_terms('2026-10-23','2026-10-23',false)"),/confirmation_required/);
 await assert.rejects(db.query("select accept_current_legal_terms('2026-10-23','2026-10-15',true)"),/confirmation_required/);
 await assert.rejects(db.query('select record_signup_consent()'),/permission denied/);
 await db.query("select accept_current_legal_terms('2026-10-23','2026-10-23',true)");
 await db.exec('reset role');
 const newReceipt=(await db.query("select * from legal_acceptances where user_id=$1 and terms_version='2026-10-23'",[previousUser])).rows[0];
 await db.exec('set role authenticated');
 await db.query("select accept_current_legal_terms('2026-10-23','2026-10-23',true)");
 await db.exec('reset role');
 assert.deepEqual((await db.query("select * from legal_acceptances where user_id=$1 and terms_version='2026-10-23'",[previousUser])).rows,[newReceipt],'repeat confirmation preserves the receipt timestamp');
 assert.deepEqual((await db.query("select * from legal_acceptances where terms_version='2026-10-15'")).rows,before.rows,'old receipt survives explicit new acceptance');
 assert.equal((await db.query("select has_function_privilege('anon','accept_current_legal_terms(text,text,boolean)','execute') allowed")).rows[0].allowed,false);
 console.log('PASS new policy signup and account receipts, atomic rejection, adult and identity checks, caller grants, idempotency and unchanged historical evidence');
}finally{await db.close()}
