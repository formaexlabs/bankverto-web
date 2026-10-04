import fs from 'node:fs';

export async function run(db,assert,{user}){
 await db.exec(fs.readFileSync('supabase/migrations/20261004172000_restore_general_api_quota.sql','utf8'));
 await db.exec(`select set_config('request.jwt.claim.sub','${user}',false);`);
 await db.exec('truncate public.api_rate_buckets');
 assert((await db.query("select consume_api_quota('api') ok")).rows[0].ok,'ordinary feature requests have a general API allowance');
 assert(!(await db.query("select consume_api_quota('unknown') ok")).rows[0].ok,'unknown rate buckets remain denied');
 for(const [bucket,limit] of [['api',120],['export',5],['processing',10],['assistant_basic',10],['assistant_advanced',20],['assistant_pro',30]]){
  const result=await db.query('select bool_and(consume_api_quota($1)) ok from generate_series(1,$2)',[bucket,bucket==='api'?119:limit]);
  assert(result.rows[0].ok,bucket+' accepts its full allowance');
  assert(!(await db.query('select consume_api_quota($1) ok',[bucket])).rows[0].ok,bucket+' rejects requests beyond its allowance');
 }
 await db.exec("update api_rate_buckets set window_start=now()-interval '2 minutes' where bucket='api'");
 assert((await db.query("select consume_api_quota('api') ok")).rows[0].ok,'API allowance resets in a new minute');
 await db.exec("select set_config('request.jwt.claim.sub','',false)");
 assert(!(await db.query("select consume_api_quota('api') ok")).rows[0].ok,'anonymous callers cannot consume an authenticated quota');
}
