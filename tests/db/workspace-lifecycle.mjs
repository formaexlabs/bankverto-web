import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

const db=new PGlite();
const owner=randomUUID(),manager=randomUUID(),outsider=randomUUID(),practice=randomUUID(),sibling=randomUUID(),personal=randomUUID();
await db.exec(`create role authenticated;create role anon;create schema auth;create schema storage;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create type app_role as enum('admin','user');
create table workspaces(id uuid primary key,name text,owner_id uuid,workspace_type text,created_at timestamptz default now());
create table billing_plans(id uuid primary key,family text,seat_limit int);
create function effective_workspace_plan(uuid) returns uuid language sql stable as $$select id from billing_plans limit 1$$;
create function is_admin() returns boolean language sql stable as $$select false$$;
create function is_workspace_member(uuid) returns boolean language sql stable as $$select false$$;
create table ca_clients(id uuid primary key default gen_random_uuid(),workspace_id uuid,name text);
create table workspace_members(workspace_id uuid,user_id uuid,role app_role,client_id uuid references ca_clients);
create table documents(id uuid primary key default gen_random_uuid(),workspace_id uuid,storage_path text,deletion_in_progress boolean default false,status text default 'completed');
create table processing_jobs(id uuid default gen_random_uuid(),workspace_id uuid,document_id uuid references documents on delete cascade,status text);
create table exports(id uuid primary key default gen_random_uuid(),workspace_id uuid,client_id uuid references ca_clients,format text default 'xlsx',status text default 'completed',storage_path text);
create table review_periods(workspace_id uuid,client_id uuid references ca_clients,reopened_at timestamptz);
create table document_review_signoffs(workspace_id uuid,document_id uuid references documents on delete cascade,reopened_at timestamptz);
create table client_documents(document_id uuid references documents on delete cascade,client_id uuid references ca_clients);
create table audit_logs(workspace_id uuid,actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb);
create table subscriptions(id uuid default gen_random_uuid(),workspace_id uuid,status text,current_period_end timestamptz);
create table payment_transactions(id uuid default gen_random_uuid(),workspace_id uuid,status text);
create table payg_credit_ledger(workspace_id uuid,pages_delta int);
create table document_usage(workspace_id uuid,pages int);
create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;grant select,delete on storage.objects to authenticated;
create function assert_financial_document_unlocked(p_document uuid) returns void language plpgsql as $$begin
 if exists(select 1 from document_review_signoffs where document_id=p_document and reopened_at is null) then raise exception 'review_period_locked';end if;
end$$;`);
for(const table of ['workspace_invites','ca_document_requests','ca_rules','ca_ledger_mappings','ca_reconciliation_items','transactions','transaction_links','transaction_allocations','financial_accounts','categories','merchant_memory','personal_budgets','personal_planning_records'])await db.exec(`create table ${table}(id uuid default gen_random_uuid(),workspace_id uuid)`);
const migration=fs.readdirSync('supabase/migrations').find(x=>x.endsWith('_isolated_ca_workspace_lifecycle.sql'));
await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));
await db.exec(`grant usage on schema auth to authenticated;grant select on workspaces to authenticated;`);
await db.query("insert into billing_plans values($1,'ca',10)",[randomUUID()]);
for(const [id,type]of[[practice,'ca'],[sibling,'ca'],[personal,'personal']]){
 await db.query('insert into workspaces(id,name,owner_id,workspace_type) values($1,$2,$3,$4)',[id,'Original practice',owner,type]);
 await db.query("insert into workspace_members(workspace_id,user_id,role) values($1,$2,'admin')",[id,owner]);
}
await db.query("insert into workspace_members(workspace_id,user_id,role) values($1,$2,'admin')",[practice,manager]);
async function identity(id,role='authenticated'){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role)}
async function call(fn,args){return (await db.query('select '+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') result',args)).rows[0].result}
async function count(table,workspace=practice){await db.exec('reset role');return(await db.query('select count(*)::int n from '+table+' where workspace_id=$1',[workspace])).rows[0].n}
for(const who of [manager,outsider,null]){
 await identity(who);
 for(const [fn,args]of[['rename_ca_workspace',[practice,'New name']],['prepare_ca_workspace_deletion',[practice,'Original practice']],['finish_ca_workspace_deletion',[practice,[]]]])await assert.rejects(()=>call(fn,args),e=>e.code==='42501','only actual owner can '+fn);
}
await identity(owner,'anon');await assert.rejects(()=>call('rename_ca_workspace',[practice,'No']),e=>e.code==='42501','anonymous execution revoked');
await identity(owner);await assert.rejects(()=>call('rename_ca_workspace',[personal,'No']),e=>e.code==='42501','Personal workspace is excluded');
for(const name of [' ','x','x'.repeat(101)])await assert.rejects(()=>call('rename_ca_workspace',[practice,name]),/invalid_workspace_name/);
assert.equal(await call('rename_ca_workspace',[practice,'  Renamed practice  ']),'Renamed practice');
assert.equal(await count('audit_logs'),1,'rename audited');
await identity(owner);await assert.rejects(()=>call('prepare_ca_workspace_deletion',[practice,'Original practice']),/workspace_name_confirmation_required/);
await db.exec('reset role');
await db.query("insert into subscriptions(workspace_id,status,current_period_end) values($1,'active',now()+interval '1 month')",[practice]);
await identity(owner);await assert.rejects(()=>call('prepare_ca_workspace_deletion',[practice,'Renamed practice']),/workspace_subscription_active/);
await db.exec('reset role');await db.query("update subscriptions set status='cancelled' where workspace_id=$1",[practice]);
await db.query("insert into payment_transactions(workspace_id,status) values($1,'pending')",[practice]);
await identity(owner);await assert.rejects(()=>call('prepare_ca_workspace_deletion',[practice,'Renamed practice']),/workspace_payment_pending/);
await db.exec('reset role');await db.query("update payment_transactions set status='captured' where workspace_id=$1",[practice]);
await db.query('insert into payg_credit_ledger values($1,500)',[practice]);await db.query('insert into document_usage values($1,30)',[practice]);
const client=(await db.query('insert into ca_clients(workspace_id,name) values($1,$2) returning id',[practice,'Synthetic client'])).rows[0].id;
const docs=[];for(let i=0;i<7;i++){const id=randomUUID();docs.push(id);await db.query('insert into documents(id,workspace_id,storage_path) values($1,$2,$3)',[id,practice,'synthetic/'+id+'.pdf']);await db.query('insert into client_documents values($1,$2)',[id,client]);}
await db.query("insert into processing_jobs(workspace_id,document_id,status) values($1,$2,'queued')",[practice,docs[0]]);
await identity(owner);await assert.rejects(()=>call('prepare_ca_workspace_deletion',[practice,'Renamed practice']),/workspace_jobs_active/);
await db.exec('reset role');await db.query("update processing_jobs set status='completed' where workspace_id=$1",[practice]);
await db.query('insert into document_review_signoffs(workspace_id,document_id) values($1,$2)',[practice,docs[0]]);
await identity(owner);await assert.rejects(()=>call('prepare_ca_workspace_deletion',[practice,'Renamed practice']),/review_period_locked/);
await db.exec('reset role');await db.query('update document_review_signoffs set reopened_at=now() where workspace_id=$1',[practice]);
await db.query('insert into review_periods(workspace_id,client_id) values($1,$2)',[practice,client]);
await identity(owner);await assert.rejects(()=>call('prepare_ca_workspace_deletion',[practice,'Renamed practice']),/review_period_locked/);
await db.exec('reset role');await db.query('update review_periods set reopened_at=now() where workspace_id=$1',[practice]);
const exportId=randomUUID(),exportPath=practice+'/'+exportId+'/bankverto-export.xlsx';
await db.query('insert into exports(id,workspace_id,client_id,storage_path) values($1,$2,$3,$4)',[exportId,practice,client,exportPath]);
await db.query("insert into storage.objects values('bankverto-exports',$1)",[exportPath]);
await identity(owner);assert.equal(await call('can_remove_workspace_export',[exportPath]),false,'storage protected before reservation');
const first=await call('prepare_ca_workspace_deletion',[practice,'Renamed practice']);assert.equal(first.documents.length,5);assert.equal(first.exports.length,1);
await assert.rejects(()=>call('rename_ca_workspace',[practice,'Changed']),/workspace_deletion_in_progress/);
await assert.rejects(()=>call('finish_ca_workspace_deletion',[practice,[exportId]]),/workspace_storage_cleanup_required/,'forged receipt cannot orphan export');
await identity(manager);assert.equal(await call('can_remove_workspace_export',[exportPath]),false,'managers cannot remove owner-reserved export');
await identity(owner);assert.equal((await db.query('delete from storage.objects where name=$1 returning name',[exportPath])).rows.length,1,'owner cleanup permitted');
await db.exec('reset role');
for(const [sql,args]of[['insert into documents(workspace_id) values($1)',[practice]],['insert into exports(workspace_id) values($1)',[practice]],['insert into ca_clients(workspace_id) values($1)',[practice]],["insert into workspace_members(workspace_id,user_id,role) values($1,$2,'user')",[practice,outsider]],['insert into client_documents values($1,$2)',[docs[0],client]],["update processing_jobs set status='processing' where workspace_id=$1",[practice]]])await assert.rejects(()=>db.query(sql,args),/workspace_deletion_in_progress/,'reservation rejects concurrent writes');
await db.query('insert into documents(workspace_id) values($1),($2)',[sibling,personal]);
for(const doc of first.documents)await db.query('delete from documents where id=$1',[doc.id]);
await identity(owner);assert.equal((await call('finish_ca_workspace_deletion',[practice,[exportId]])).remaining,2);
const next=await call('prepare_ca_workspace_deletion',[practice,'Renamed practice']);assert.equal(next.documents.length,2,'retry only returns remaining sources');
await db.exec('reset role');for(const doc of next.documents)await db.query('delete from documents where id=$1',[doc.id]);
await identity(owner);assert.equal((await call('finish_ca_workspace_deletion',[practice,[]])).deleted,true);
assert.equal((await call('finish_ca_workspace_deletion',[practice,[]])).alreadyDeleted,true,'repeat idempotent');
assert.equal((await db.query('select * from get_user_ca_workspaces() where workspace_id=$1',[practice])).rows.length,0,'deleted practice hidden');
assert.equal(await call('is_ca_workspace_manager',[practice]),false);assert.equal(await call('is_workspace_member',[practice]),false,'tombstone denies access');
for(const table of ['documents','exports','ca_clients','workspace_members','review_periods'])assert.equal(await count(table),0,table+' cleaned');
for(const table of ['subscriptions','payment_transactions','payg_credit_ledger','document_usage'])assert.equal(await count(table),1,table+' history retained');
assert.equal(await count('documents',sibling),1);assert.equal(await count('documents',personal),1,'other workspace data preserved');
await db.exec('reset role');await assert.rejects(()=>db.query('insert into documents(workspace_id) values($1)',[practice]),/workspace_deletion_in_progress/,'deleted practice cannot be reused');
console.log('PASS CA lifecycle: owner-only rename, confirmations, resumable cleanup, concurrency reservation, Storage RLS, tombstones, billing/usage retention and cross-workspace isolation');
await db.close();
