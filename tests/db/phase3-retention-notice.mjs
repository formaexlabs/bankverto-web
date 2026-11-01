import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
 create table public.legal_acceptances(user_id uuid references auth.users(id),terms_version text,privacy_version text,adult_confirmed boolean,accepted_at timestamptz default now(),primary key(user_id,terms_version));
 alter table public.legal_acceptances enable row level security;
 grant select on public.legal_acceptances to authenticated;
 create policy own_acceptance on public.legal_acceptances for select to authenticated using(user_id=auth.uid());`);
 await db.exec(fs.readFileSync('database/supabase/migrations/20261023042443_global_policy_versions.sql','utf8'));
 await db.exec('create trigger record_consent after insert on auth.users for each row execute function public.record_signup_consent()');
 const id='00000000-0000-4000-8000-000000000001';
 const metadata=(terms,privacy=terms,adult=true)=>({terms_accepted:true,terms_version:terms,privacy_version:privacy,adult_confirmed:adult});
 await db.query('insert into auth.users values($1,$2)',[id,metadata('2026-10-23')]);
 const original=(await db.query('select accepted_at from legal_acceptances where user_id=$1',[id])).rows[0].accepted_at;
 const migration=fs.readdirSync('database/supabase/migrations').find(n=>n.endsWith('_phase3_retention_notice.sql'));
 await db.exec(fs.readFileSync('database/supabase/migrations/'+migration,'utf8'));
 await db.query('insert into auth.users values(gen_random_uuid(),$1)',[metadata('2026-11-01')]);
 for(const data of [metadata('2026-10-15'),metadata('2026-11-01','2026-10-23'),metadata('2026-11-01','2026-11-01',false)])
  await assert.rejects(()=>db.query('insert into auth.users values(gen_random_uuid(),$1)',[data]),/current_.*required/);
 const graceOpen=(await db.query("select now()<'2026-11-08T00:00:00Z'::timestamptz ok")).rows[0].ok;
 if(graceOpen)await db.query('insert into auth.users values(gen_random_uuid(),$1)',[metadata('2026-10-23')]);
 else await assert.rejects(()=>db.query('insert into auth.users values(gen_random_uuid(),$1)',[metadata('2026-10-23')]),/current_terms_acceptance_required/);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 await db.exec('set role authenticated');
 await db.query("select accept_current_legal_terms('2026-11-01','2026-11-01',true)");
 await db.query("select accept_current_legal_terms('2026-11-01','2026-11-01',true)");
 const own=(await db.query('select * from legal_acceptances order by terms_version')).rows;
 assert.equal(own.length,2,'new acceptance is append-only and idempotent');
 assert.equal(own[0].accepted_at.getTime(),original.getTime(),'historical consent timestamp is preserved');
 assert.equal(own[1].privacy_version,'2026-11-01');
 await db.exec('reset role');
 assert.equal((await db.query("select has_function_privilege('anon','accept_current_legal_terms(text,text,boolean)','execute') ok")).rows[0].ok,false);
 assert.equal((await db.query("select has_function_privilege('authenticated','record_signup_consent()','execute') ok")).rows[0].ok,false);
 console.log('PASS current retention-policy signup/acceptance, bounded previous-version grace, immutable history, idempotency, RLS and function grants');
}finally{await db.close()}
