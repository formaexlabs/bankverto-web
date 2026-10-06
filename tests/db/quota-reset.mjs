import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

export async function run(db,assert) {
 await db.exec('reset role');
 await db.exec(fs.readFileSync('supabase/migrations/20261005063000_audited_monthly_quota_reset.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261006060000_separate_personal_ca_upload_quotas.sql','utf8'));
 await db.exec("update billing_plans set upload_limit=5,page_limit=500 where code in ('personal_free','ca_free')");
 const users=[];
 for(let n=0;n<2;n++){
  const user=randomUUID(),personal=randomUUID(),practice=randomUUID(),personalDocuments=[],practiceDocuments=[];
  await db.query("insert into auth.users(id,raw_user_meta_data) values($1,'{\"terms_accepted\":true,\"terms_version\":\"2026-09-27\"}'::jsonb)",[user]);
  await db.query("insert into profiles(id,role) values($1,'user')",[user]);
  for(const [workspace,type] of [[personal,'personal'],[practice,'ca']]){
   await db.query('insert into workspaces(id,owner_id,workspace_type) values($1,$2,$3)',[workspace,user,type]);
   await db.query("insert into workspace_members(workspace_id,user_id,role) values($1,$2,'admin')",[workspace,user]);
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.query("select set_config('request.jwt.claim.role','authenticated',false)");

  for(let i=0;i<3;i++){
   const id=randomUUID();practiceDocuments.push(id);
   await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'completed')",[id,practice,user]);
   await db.query('select enforce_document_page_quota($1,100)',[id]);
  }
  const mixed=(await db.query('select * from get_monthly_personal_usage($1)',[user])).rows[0];
  assert(mixed.upload_count===0&&mixed.page_count===0,'CA uploads do not consume Personal Free allowance');
  assert((await db.query('select can_upload() ok')).rows[0].ok,'Personal Free allowance remains available after CA uploads');

  for(let i=0;i<5;i++){
   const id=randomUUID();personalDocuments.push(id);
   await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'completed')",[id,personal,user]);
   await db.query('select enforce_document_page_quota($1,100)',[id]);
  }
  const before=(await db.query('select * from get_monthly_personal_usage($1)',[user])).rows[0];
  assert(before.upload_count===5&&before.page_count===500,'Personal Free allowance counts only personal uploads');
  assert(!(await db.query('select can_upload() ok')).rows[0].ok,'exhausted Personal Free user cannot upload another personal statement');

  for(let i=0;i<2;i++){
   const id=randomUUID();practiceDocuments.push(id);
   await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'completed')",[id,practice,user]);
   await db.query('select enforce_document_page_quota($1,100)',[id]);
  }
  assert((await db.query('select pages_used from get_ca_workspace_usage($1)',[practice])).rows[0].pages_used===500,'CA Free page allowance remains independent from Personal Free');
  try{await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'uploaded')",[randomUUID(),practice,user]);throw Error('sixth CA upload succeeded')}
  catch(e){assert(e.message==='monthly_upload_limit_reached','CA Free independently blocks its sixth upload');}

  users.push({user,personal,practice,personalDocuments,practiceDocuments});
 }
 const history=randomUUID();
 await db.query("insert into document_usage(document_id,workspace_id,user_id,period_start,pages) values($1,$2,$3,(date_trunc('month',now())-interval '1 month')::date,17)",[history,users[0].personal,users[0].user]);
 await db.exec('set role authenticated');
 try{await db.exec('update document_usage set quota_reset_at=now()');throw Error('client reset succeeded')}
 catch(e){assert(e.message.includes('permission denied'),'ordinary client cannot grant its own quota waiver');}
 await db.exec('reset role');
 await db.exec("update document_usage set quota_reset_at=now() where period_start=date_trunc('month',now() at time zone 'UTC')::date and quota_reset_at is null");
 assert((await db.query('select quota_reset_at from document_usage where document_id=$1',[history])).rows[0].quota_reset_at===null,'administrative monthly reset preserves previous-period usage');
 for(const {user,personal,practice,personalDocuments} of users){
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const reset=(await db.query('select * from get_monthly_personal_usage($1)',[user])).rows[0];
  assert(reset.upload_count===0&&reset.page_count===0,'reset reports zero uploads and personal pages for every affected user');
  assert((await db.query('select pages_used from get_ca_workspace_usage($1)',[practice])).rows[0].pages_used===0,'CA workspace page allowance resets consistently');
  assert((await db.query('select can_upload() ok')).rows[0].ok,'reset restores upload eligibility');
  assert((await db.query('select count(*)::int n,sum(pages)::int pages from document_usage where user_id=$1 and quota_reset_at is not null',[user])).rows[0].n===10,'reset retains all old usage records for audit');
  await db.query('select enforce_document_page_quota($1,120)',[personalDocuments[0]]);
  assert((await db.query('select page_count from get_monthly_personal_usage($1)',[user])).rows[0].page_count===0,'retrying a reset-era document does not consume renewed allowance');
  assert((await db.query('select pages from document_usage where document_id=$1',[personalDocuments[0]])).rows[0].pages===120,'retry retains the latest old-document page evidence');
  let fresh;
  for(let i=0;i<5;i++){
   const id=randomUUID();fresh=id;
   await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'completed')",[id,personal,user]);
   await db.query('select enforce_document_page_quota($1,100)',[id]);
  }
  await db.query('delete from documents where id=$1',[fresh]);
  const consumed=(await db.query('select * from get_monthly_personal_usage($1)',[user])).rows[0];
  assert(consumed.upload_count===5&&consumed.page_count===500,'new uploads consume the normal allowance and deletion still does not refund it');
  try{await db.query("insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'uploaded')",[randomUUID(),personal,user]);throw Error('sixth upload succeeded')}
  catch(e){assert(e.message==='monthly_upload_limit_reached','normal upload cap is enforced again after the reset');}
 }
 await db.exec('reset role');
}
