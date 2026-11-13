import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite();
const owner='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',workspace='33333333-3333-4333-8333-333333333333',foreign='44444444-4444-4444-8444-444444444444';
await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function public.is_admin() returns boolean language sql stable as $$select false$$;
create table workspaces(id uuid primary key,owner_id uuid,workspace_type text);
create table ca_clients(id uuid primary key default gen_random_uuid(),workspace_id uuid,name text,email text,status text default 'active',created_at timestamptz default now());
create table documents(id uuid primary key default gen_random_uuid(),workspace_id uuid,storage_path text,deletion_in_progress boolean default false,financial_account_id uuid,status text default 'completed',statement_metadata jsonb);
create table transactions(id uuid primary key default gen_random_uuid(),document_id uuid references documents on delete cascade,transaction_date date);
create table document_review_signoffs(document_id uuid references documents on delete cascade,reopened_at timestamptz);
create table audit_logs(workspace_id uuid,actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb);
create table workspace_members(workspace_id uuid,user_id uuid,role text,client_id uuid constraint workspace_members_client_fk references ca_clients on delete set null);
create table client_documents(document_id uuid references documents on delete cascade,client_id uuid constraint client_documents_client_id_fkey references ca_clients on delete cascade);
create table exports(id uuid default gen_random_uuid(),workspace_id uuid,format text default 'xlsx',status text default 'completed',storage_path text,client_id uuid constraint exports_client_id_fkey references ca_clients on delete set null);
create table ca_document_requests(id uuid default gen_random_uuid(),workspace_id uuid,client_id uuid constraint ca_document_requests_client_id_fkey references ca_clients on delete cascade);
create table review_periods(id uuid default gen_random_uuid(),workspace_id uuid,financial_account_id uuid,reopened_at timestamptz,period_start date,period_end date,client_id uuid references ca_clients);
insert into workspaces values('${workspace}','${owner}','ca'),('${foreign}','${guest}','ca');
insert into workspace_members(workspace_id,user_id,role) values('${workspace}','${owner}','admin'),('${foreign}','${guest}','admin');`);
for(const name of ['is_ca_workspace_manager','can_access_ca_client'])await db.exec(fs.readFileSync('tests/db/fixtures/functions/'+name+'.sql','utf8'));
await db.exec(`alter table ca_clients enable row level security;create policy ca_clients_manager_delete on ca_clients for delete to authenticated using(public.is_ca_workspace_manager(workspace_id));create policy ca_clients_select_scoped on ca_clients for select to authenticated using(public.is_ca_workspace_manager(workspace_id) or public.can_access_ca_client(id));grant usage on schema auth to authenticated;grant select,delete on ca_clients to authenticated;`);
await db.exec(fs.readFileSync('supabase/migrations/20261006042635_protect_client_delete_links.sql','utf8'));
async function identity(user){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role authenticated');}
async function client(ws=workspace){await db.exec('reset role');return (await db.query('insert into ca_clients(workspace_id,name) values($1,$2) returning id',[ws,'Synthetic client'])).rows[0].id;}
const empty=await client();await identity(owner);
assert.equal((await db.query('delete from ca_clients where id=$1 returning id',[empty])).rows.length,1,'manager can delete an empty client');
assert.equal((await db.query('delete from ca_clients where id=$1 returning id',[empty])).rows.length,0,'repeated deletion is harmless');
const sibling=await client(foreign);await identity(owner);
assert.equal((await db.query('delete from ca_clients where id=$1 returning id',[sibling])).rows.length,0,'manager cannot delete another practice client through the Data API');
await db.exec('reset role');await db.exec(`insert into documents(workspace_id) values('${workspace}');`);
for(const table of ['client_documents','exports','ca_document_requests','review_periods','workspace_members']){
 const id=await client();
 if(table==='workspace_members')await db.query("insert into workspace_members(workspace_id,user_id,role,client_id) values($1,$2,'client',$3)",[workspace,guest,id]);
 else if(table==='client_documents')await db.query('insert into client_documents(document_id,client_id) values((select id from documents limit 1),$1)',[id]);
 else await db.query('insert into '+table+'(client_id) values($1)',[id]);
 await identity(owner);
 await assert.rejects(()=>db.query('delete from ca_clients where id=$1',[id]),e=>e.code==='23503',table+' blocks deletion atomically');
 await db.exec('reset role');
 assert.equal((await db.query('select count(*)::int n from '+table+' where client_id=$1',[id])).rows[0].n,1,table+' association is preserved');
 if(table==='workspace_members'){
  await identity(guest);assert.equal((await db.query('select id from ca_clients where id=$1',[id])).rows.length,1,'assigned portal user can read their client');
  assert.equal((await db.query('delete from ca_clients where id=$1 returning id',[id])).rows.length,0,'portal user cannot delete their own client');await db.exec('reset role');
 }
 await db.query('delete from '+table+' where client_id=$1',[id]);await identity(owner);
 assert.equal((await db.query('delete from ca_clients where id=$1 returning id',[id])).rows.length,1,'client can be deleted after removing '+table+' link');
}

await db.exec('reset role');
const reviewSQL=fs.readFileSync('supabase/migrations/20261005183000_review_accounting_workflows.sql','utf8');
await db.exec(reviewSQL.slice(reviewSQL.indexOf('create or replace function public.assert_financial_document_unlocked'),reviewSQL.indexOf('create or replace function public.set_document_review_signoff')));
await db.exec(fs.readFileSync('supabase/migrations/20261006050102_cascade_ca_client_deletion.sql','utf8'));
await db.exec(`create schema storage;create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,delete on storage.objects to authenticated;`);
await db.exec(fs.readFileSync('supabase/migrations/20261006051415_scoped_client_export_storage.sql','utf8'));
await db.exec(fs.readFileSync('supabase/migrations/20261019173459_verify_client_export_cleanup.sql','utf8'));
await db.exec(`grant insert,update on public.ca_clients to authenticated;
create policy ca_clients_manager_insert on public.ca_clients for insert to authenticated with check(public.is_ca_workspace_manager(workspace_id));
create policy ca_clients_manager_update on public.ca_clients for update to authenticated using(public.is_ca_workspace_manager(workspace_id));`);
await db.exec(fs.readFileSync('database/supabase/migrations/20261113160952_protect_ca_client_deletion_lifecycle.sql','utf8'));
async function prepare(id,ws=workspace){await identity(owner);return (await db.query('select prepare_ca_client_deletion($1,$2) result',[ws,id])).rows[0].result;}
async function finish(id,exports=[]){await identity(owner);return (await db.query('select finish_ca_client_deletion($1,$2,$3) result',[workspace,id,exports])).rows[0].result;}
async function document(id,sharedWith){await db.exec('reset role');const d=(await db.query('insert into documents(workspace_id,storage_path) values($1,$2) returning id',[workspace,'synthetic/source.pdf'])).rows[0].id;await db.query('insert into client_documents(document_id,client_id) values($1,$2)',[d,id]);if(sharedWith)await db.query('insert into client_documents(document_id,client_id) values($1,$2)',[d,sharedWith]);await db.query("insert into transactions(document_id,transaction_date) values($1,'2026-09-01')",[d]);return d;}
async function count(table,key,id){await db.exec('reset role');return (await db.query('select count(*)::int n from '+table+' where '+key+'=$1',[id])).rows[0].n;}
const target=await client(),other=await client();const exclusive=[];for(let i=0;i<7;i++)exclusive.push(await document(target));const shared=await document(target,other);
await db.exec('reset role');await db.query("insert into workspace_members(workspace_id,user_id,role,client_id) values($1,$2,'client',$3)",[workspace,guest,target]);
const exportId=(await db.query('insert into exports(workspace_id,client_id) values($1,$2) returning id',[workspace,target])).rows[0].id;
const foreignExport=(await db.query('insert into exports(workspace_id,client_id) values($1,$2) returning id',[workspace,other])).rows[0].id;
await db.query('insert into review_periods(workspace_id,client_id,reopened_at) values($1,$2,now())',[workspace,target]);await db.query('insert into ca_document_requests(workspace_id,client_id) values($1,$2)',[workspace,target]);
const exportPath=workspace+'/'+exportId+'/bankverto-export.xlsx';
await db.exec('reset role');await db.query("insert into storage.objects values('bankverto-exports',$1),('bankverto-exports',$2)",[exportPath,workspace+'/'+foreignExport+'/bankverto-export.xlsx']);
await identity(owner);assert.equal((await db.query('select can_remove_client_export($1) allowed',[exportPath])).rows[0].allowed,false,'exports stay protected before cascade reservation');
const editable=(await db.query("insert into ca_clients(workspace_id,name) values($1,'Editable') returning id",[workspace])).rows[0].id;
assert.equal((await db.query("update ca_clients set name='Renamed' where id=$1 returning name",[editable])).rows[0].name,'Renamed');
assert.equal((await db.query("select has_column_privilege('authenticated','public.ca_clients','deletion_started_at','INSERT') as allowed")).rows[0].allowed,false);
assert.equal((await db.query("select has_column_privilege('authenticated','public.ca_clients','deletion_started_at','UPDATE') as allowed")).rows[0].allowed,false);
const batch=await prepare(target);
await assert.rejects(()=>finish(target,[exportId]),/client_storage_cleanup_required/,'forged cleanup receipt cannot orphan a stored export');
assert.equal(await count('exports','id',exportId),1,'failed cleanup keeps the export recovery record');
assert.equal(await count('storage.objects','name',exportPath),1,'failed cleanup does not remove storage metadata');
await identity(owner);
assert.equal((await db.query('select can_remove_client_export($1) allowed',[exportPath])).rows[0].allowed,true);
assert.equal((await db.query('select can_remove_client_export($1) allowed',[workspace+'/'+foreignExport+'/bankverto-export.xlsx'])).rows[0].allowed,false);
await identity(guest);assert.equal((await db.query('select can_remove_client_export($1) allowed',[exportPath])).rows[0].allowed,false);assert.equal((await db.query('delete from storage.objects where name=$1 returning name',[exportPath])).rows.length,0,'non-manager cannot remove export object');
await identity(owner);assert.equal((await db.query('delete from storage.objects where name=$1 returning name',[exportPath])).rows.length,1,'manager can remove reserved client export through storage RLS');
assert.equal((await db.query('delete from storage.objects returning name')).rows.length,0,'sibling exports remain protected');assert.equal(batch.documents.length,5);assert.equal(batch.exports.length,1);assert.equal(batch.exports[0].storage_path,workspace+'/'+exportId+'/bankverto-export.xlsx');assert.ok(!batch.documents.some(d=>d.id===shared));
assert.equal(await count('documents','deletion_in_progress',true),8,'all target sources reserved, including shared sources');
await db.exec('reset role');
for(const [sql,args] of [["insert into client_documents(document_id,client_id) values($1,$2)",[shared,other]],['insert into exports(workspace_id,client_id) values($1,$2)',[workspace,target]],["insert into workspace_members(workspace_id,user_id,role,client_id) values($1,$2,'client',$3)",[workspace,guest,target]],['insert into review_periods(workspace_id,client_id,reopened_at) values($1,$2,now())',[workspace,target]],["update exports set status='processing' where id=$1",[exportId]]])await assert.rejects(()=>db.query(sql,args),e=>/deletion_in_progress/.test(e.message),'pending deletion blocks new references and exporter claims');
const early=await finish(target,[foreignExport]);assert.equal(early.pending,true);assert.equal(early.remaining,8);assert.equal(await count('exports','id',foreignExport),1,'foreign export IDs ignored');assert.equal(await count('ca_clients','id',target),1,'client retained until exclusive records removed');
for(const d of batch.documents){await db.exec('reset role');await db.query('delete from documents where id=$1',[d.id]);assert.equal(await count('transactions','document_id',d.id),0);}
const progress=await finish(target,[exportId]);assert.equal(progress.remaining,2);assert.equal(await count('exports','id',exportId),0);
const resumed=await prepare(target);assert.equal(resumed.documents.length,2,'retry manifests only remaining sources');for(const d of resumed.documents){await db.exec('reset role');await db.query('delete from documents where id=$1',[d.id]);}
const done=await finish(target);assert.equal(done.deleted,true);assert.equal(done.sharedStatementsKept,1);for(const table of ['ca_clients','exports','workspace_members','review_periods','ca_document_requests','client_documents'])assert.equal(await count(table,table==='ca_clients'?'id':'client_id',target),0,table+' client records removed');
assert.equal(await count('documents','id',shared),1);assert.equal(await count('transactions','document_id',shared),1);assert.equal(await count('client_documents','client_id',other),1);
assert.equal((await db.query('select deletion_in_progress from documents where id=$1',[shared])).rows[0].deletion_in_progress,false,'shared source released');
assert.equal(await count('audit_logs','entity_id',target),1,'one atomic audit');assert.equal((await finish(target)).alreadyDeleted,true);assert.equal(await count('audit_logs','entity_id',target),1);
const running=await client();await db.exec('reset role');await db.query("insert into exports(workspace_id,client_id,status) values($1,$2,'processing')",[workspace,running]);await assert.rejects(()=>prepare(running),e=>e.message.includes('client_export_processing'));await db.exec('reset role');assert.equal((await db.query('select deletion_started_at from ca_clients where id=$1',[running])).rows[0].deletion_started_at,null);
const locked=await client(),lockedDoc=await document(locked);await db.exec('reset role');await db.query('insert into document_review_signoffs(document_id) values($1)',[lockedDoc]);await assert.rejects(()=>prepare(locked),e=>e.message.includes('review_period_locked'));await db.exec('reset role');assert.equal((await db.query('select deletion_in_progress from documents where id=$1',[lockedDoc])).rows[0].deletion_in_progress,false);
const periodClient=await client();await db.query('insert into review_periods(workspace_id,client_id) values($1,$2)',[workspace,periodClient]);await assert.rejects(()=>prepare(periodClient),e=>e.message.includes('review_period_locked'));
const managed=await client();await db.query('update workspace_members set client_id=$1 where workspace_id=$2 and user_id=$3',[managed,workspace,owner]);await assert.rejects(()=>prepare(managed),e=>e.message.includes('client_manager_assignment'));await db.exec('reset role');await db.query('update workspace_members set client_id=null where client_id=$1',[managed]);
await identity(guest);for(const fn of ['prepare_ca_client_deletion','finish_ca_client_deletion'])await assert.rejects(()=>db.query('select '+fn+'($1,$2)',[workspace,managed]),e=>e.code==='42501');
await assert.rejects(()=>prepare(sibling,foreign),e=>e.code==='42501');assert.equal((await prepare(sibling)).missing,true,'foreign client ID discloses no records');
await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub','',false)");await db.exec('set role authenticated');await assert.rejects(()=>db.query('select prepare_ca_client_deletion($1,$2)',[workspace,managed]),e=>e.code==='42501');
await db.exec('reset role');await db.exec('set role anon');await assert.rejects(()=>db.query('select prepare_ca_client_deletion($1,$2)',[workspace,managed]),e=>e.code==='42501');
console.log('PASS database cascade: exclusive statements/transactions, shared preservation, resumable batches, exports, portal/history cleanup, lock and cross-workspace protections');await db.close();
