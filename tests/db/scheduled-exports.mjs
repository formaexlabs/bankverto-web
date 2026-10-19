import fs from 'node:fs';
export async function run(db,assert,{plan}){
 await db.exec('reset role');
 await db.exec(fs.readFileSync('supabase/migrations/20261011130000_scheduled_exports.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261019130000_scheduled_export_entitlement_enforcement.sql','utf8'));
 const originalFeatures=(await db.query('select features from billing_plans where id=$1',[plan])).rows[0].features;
 const u='ae000000-0000-4000-8000-000000000001';
 const w='ae000000-0000-4000-8000-000000000002';
 const d='ae000000-0000-4000-8000-000000000003';
 const outsider='ae000000-0000-4000-8000-000000000004';
 const policy={terms_accepted:true,terms_version:'2026-10-10',privacy_version:'2026-10-10',adult_confirmed:true};
 await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3),($4,$5,$3)',
  [u,'schedule-owner@example.test',policy,outsider,'schedule-outsider@example.test']);
 await db.query("insert into profiles(id,role) values($1,'user'),($2,'user')",[u,outsider]);
 await db.query("insert into workspaces(id,owner_id,workspace_type) values($1,$2,'personal')",[w,u]);
 await db.query("insert into workspace_members(workspace_id,user_id,role) values($1,$2,'user')",[w,u]);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 await db.query("select set_config('request.jwt.claim.role','authenticated',false)");
 await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'completed')",[d,w,u]);
 await db.query("insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction) values($1,$2,(now() at time zone 'UTC')::date-1,42.50,'INR','debit')",[w,d]);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 await db.query("select set_config('request.jwt.claim.role','authenticated',false)");
 await db.exec('set role authenticated');
 const save=()=>db.query("select save_export_schedule($1,'daily','csv',null) id",[w]);
 try{await save();throw Error('free schedule accepted')}catch(e){assert(e.message.includes('scheduled_export_feature_unavailable'),'format access alone does not grant scheduled exports')}
 await db.exec('reset role');
 await db.query("update billing_plans set features=coalesce(features,'[]'::jsonb)||'[\"scheduled_exports\"]'::jsonb where id=$1",[plan]);
 await db.exec('set role authenticated');
 const scheduleId=(await save()).rows[0].id;
 assert(Boolean(scheduleId),'personal owner can enable a CSV export schedule');
 const current=(await db.query('select * from export_schedules where id=$1',[scheduleId])).rows[0];
 assert(current.enabled&&current.format==='csv'&&current.frequency==='daily','settings are stored under RLS');
 try{await db.query('update export_schedules set format=$1 where id=$2',['json',scheduleId]);throw Error('direct UPDATE worked')}
 catch(e){assert(e.message.includes('permission denied'),'browser cannot bypass schedule RPC or audit')}
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
 assert((await db.query('select * from export_schedules where id=$1',[scheduleId])).rows.length===0,'foreign user cannot read schedule');
 try{await save();throw Error('foreign update worked')}
 catch(e){assert(e.message.includes('scheduled_export_access_denied'),'foreign user cannot change existing schedule')}
 await db.exec('reset role');
 await db.query('update export_schedules set next_run_at=now()-interval \'2 days\' where id=$1',[scheduleId]);
 await db.query("select set_config('request.jwt.claim.role','service_role',false)");
 await db.exec('set role service_role');
 const first=(await db.query('select claim_due_export_schedule() data')).rows[0].data;
 assert(first.status==='ready'&&typeof first.exportId==='string','service claims an authorized due snapshot');
 const second=(await db.query('select claim_due_export_schedule() data')).rows[0].data;
 assert(second.exportId===first.exportId,'duplicate cron returns exactly the same pending export');
 await db.exec('reset role');
 assert((await db.query('select row_count n from exports where id=$1',[first.exportId])).rows[0].n===1,'scheduled snapshot includes yesterday only');
 await db.exec('set role service_role');
 assert((await db.query('select ack_scheduled_export_dispatch($1) ok',[first.exportId])).rows[0].ok,'queue acknowledgement releases pending marker');
 assert(!(await db.query('select ack_scheduled_export_dispatch($1) ok',[first.exportId])).rows[0].ok,'repeat acknowledgement is safe');
 assert((await db.query('select claim_due_export_schedule() data')).rows[0].data.status==='idle','schedule is not prepared twice in one period');
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.role','authenticated',false)");
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 await db.exec('set role authenticated');
 assert((await db.query('select disable_export_schedule($1) ok',[w])).rows[0].ok,'owner can disable schedule');
 assert((await db.query('select enabled from export_schedules where id=$1',[scheduleId])).rows[0].enabled===false,'disable takes effect');
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.role','service_role',false)");
 await db.exec('set role service_role');
 assert((await db.query('select claim_due_export_schedule() data')).rows[0].data.status==='idle','disabled schedule never dispatches');
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.role','authenticated',false)");
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 await db.exec('set role authenticated');await save();await db.exec('reset role');
 await db.query('update billing_plans set features=$1::jsonb where id=$2',[JSON.stringify(originalFeatures),plan]);
 await db.query("update export_schedules set next_run_at=now()-interval '2 days',last_attempt_on=null where id=$1",[scheduleId]);
 const before=(await db.query('select count(*) n from exports where workspace_id=$1',[w])).rows[0].n;
 await db.query("select set_config('request.jwt.claim.role','service_role',false)");await db.exec('set role service_role');
 assert((await db.query('select claim_due_export_schedule() data')).rows[0].data.status==='skipped','downgraded schedule cannot prepare another snapshot');
 assert((await db.query("select current_setting('request.jwt.claim.role') role")).rows[0].role==='service_role','failed entitlement check restores the service claims');
 await db.exec('reset role');
 const blocked=(await db.query('select enabled,last_error_code from export_schedules where id=$1',[scheduleId])).rows[0];
 assert(!blocked.enabled&&blocked.last_error_code==='feature_unavailable','downgraded schedule is disabled with an explicit reason');
 assert((await db.query('select count(*) n from exports where workspace_id=$1',[w])).rows[0].n===before,'downgrade does not create an export');
 console.log('PASS scheduled export tenant RLS, quota-preserving snapshot, duplicate dispatch idempotency, disable');
}
