import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema cron;
 create table cron.job(jobname text,schedule text,command text);
 create function cron.schedule(n text,s text,c text) returns bigint language plpgsql as $$begin insert into cron.job values(n,s,c);return 1;end$$;`);
 await db.exec(readFileSync('database/supabase/migrations/20261127193810_anonymous_conversion_reservations.sql','utf8'));
 const hash=n=>n.toString(16).padStart(64,'0'),notice='2026-11-27-anonymous-preview-1';
 const reserve=(n,visitor=n,challenge=n,version=notice)=>db.query('select public.reserve_anonymous_conversion($1,$2,$3,$4) as ok',[hash(n),hash(visitor+1000),hash(challenge+2000),version]).then(r=>r.rows[0].ok);
 const consume=(n,visitor=n,version=notice)=>db.query('select public.consume_anonymous_conversion($1,$2,$3) as ok',[hash(n),hash(visitor+1000),version]).then(r=>r.rows[0].ok);
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(reserve(1),/permission denied/);
  await assert.rejects(consume(1),/permission denied/);
  await assert.rejects(db.exec('select * from public.anonymous_conversion_reservations'),/permission denied/);
  await db.exec('reset role');
 }
 await db.exec('set role service_role');
 assert.equal(await reserve(1,1,1,'old'),false);
 assert.equal(await reserve(1),true);
 assert.equal(await reserve(2,1),false,'same visitor cannot repeat');
 assert.equal(await reserve(2,2,1),false,'replayed challenge cannot be used by another visitor');
 assert.equal(await consume(1,9),false);
 assert.equal(await consume(1,1,'old'),false);
 assert.equal(await consume(1),true);
 assert.equal(await consume(1),false,'consumption is one-use');
 assert.equal(await reserve(2),true);
 assert.equal(await reserve(3),false,'burst allowance does not reset on consumption');
 // Move prior reservations outside the ten-minute window, still inside rolling daily allowance.
 await db.exec("update public.anonymous_conversion_reservations set created_at=now()-interval '11 minutes'");
 assert.equal(await consume(2),false,'expired reservation cannot be consumed');
 for(let n=3;n<=10;n++){
  assert.equal(await reserve(n),true);
  await db.exec("update public.anonymous_conversion_reservations set created_at=now()-interval '11 minutes'");
 }
 assert.equal(await reserve(11),false,'daily allowance counts every reservation, not just successful conversions');
 await db.exec("update public.anonymous_conversion_reservations set created_at=now()-interval '26 hours'");
 assert.equal(await reserve(11),true);
 assert.equal((await db.query('select count(*)::int n from public.anonymous_conversion_reservations')).rows[0].n,1);
 await db.exec("update public.anonymous_conversion_reservations set created_at=now()-interval '26 hours'; select public.purge_anonymous_conversion_reservations()");
 assert.equal((await db.query('select count(*)::int n from public.anonymous_conversion_reservations')).rows[0].n,0);
 await db.exec('reset role');
 assert.deepEqual((await db.query('select jobname,schedule,command from cron.job')).rows,[{jobname:'bankverto-anonymous-conversion-retention',schedule:'17 * * * *',command:'select public.purge_anonymous_conversion_reservations();'}]);
 assert.equal((await db.query("select relrowsecurity from pg_class where relname='anonymous_conversion_reservations'")).rows[0].relrowsecurity,true);
 console.log('PASS anonymous reservation SQL: grants/RLS, rolling daily and burst caps, replay/IP binding, one-use expiry, no refund, retention and cron registration (stubbed scheduler)');
}finally{await db.close()}
