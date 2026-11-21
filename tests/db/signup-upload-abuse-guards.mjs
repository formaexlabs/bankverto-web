import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const migrations = 'database/supabase/migrations';
const migration = readdirSync(migrations).find(name => name.endsWith('_signup_and_statement_upload_abuse_guards.sql'));
assert(migration);
const db = new PGlite();

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema private;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table public.documents (id integer primary key, workspace text);
    create table public.api_rate_buckets (
      user_id uuid not null references auth.users(id),
      bucket text not null,
      window_start timestamptz not null,
      requests integer not null,
      primary key(user_id, bucket)
    );
    grant usage on schema auth to authenticated;
    grant insert, select, update on public.documents to authenticated;
  `);
  await db.exec(readFileSync(migrations + '/' + migration, 'utf8'));

  const actor = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  for (const email of ['qa@mailinator.com', 'Qa@Sub.YopMail.com.', 'qa@sharklasers.com']) {
    await assert.rejects(db.query('insert into auth.users values ($1, $2)', [actor, email]), /disposable_email_domain/);
  }
  await db.query('insert into auth.users values ($1, $2), ($3, $4)', [
    actor, 'qa@notmailinator.com', second, 'qa@example.test',
  ]);
  await assert.rejects(
    db.query("update auth.users set email='qa@temp-mail.org' where id=$1", [actor]),
    /disposable_email_domain/,
  );

  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [actor]);
  await db.exec("set role authenticated; insert into documents select i, 'personal' from generate_series(1,30) i");
  await assert.rejects(
    db.exec("insert into documents values (31, 'different workspace')"),
    error => error.code === 'PT429' && error.message === 'statement_upload_rate_limited',
  );
  await db.exec("update documents set workspace='personal' where id=1");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [second]);
  await db.exec("insert into documents values (31, 'different workspace'); reset role");
  await db.query("update api_rate_buckets set window_start=window_start-interval '1 minute' where user_id=$1", [actor]);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [actor]);
  await db.exec("set role authenticated; insert into documents values (32, 'personal'); reset role");
  assert.equal((await db.query("select requests from api_rate_buckets where user_id=$1 and bucket='statement_upload'", [actor])).rows[0].requests, 1);
  console.log('PASS database email guard, account-wide upload limit, saved uploads, independent actors, and window reset');
} finally {
  await db.close();
}
