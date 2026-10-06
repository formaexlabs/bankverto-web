import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite();
const owner='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',workspace='33333333-3333-4333-8333-333333333333',foreign='44444444-4444-4444-8444-444444444444';
await db.exec(`create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function public.is_admin() returns boolean language sql stable as $$select false$$;
create table workspaces(id uuid primary key,owner_id uuid,workspace_type text);
create table ca_clients(id uuid primary key default gen_random_uuid(),workspace_id uuid,name text);
create table workspace_members(workspace_id uuid,user_id uuid,role text,client_id uuid constraint workspace_members_client_fk references ca_clients on delete set null);
create table client_documents(document_id uuid,client_id uuid constraint client_documents_client_id_fkey references ca_clients on delete cascade);
create table exports(id uuid default gen_random_uuid(),client_id uuid constraint exports_client_id_fkey references ca_clients on delete set null);
create table ca_document_requests(id uuid default gen_random_uuid(),client_id uuid constraint ca_document_requests_client_id_fkey references ca_clients on delete cascade);
create table review_periods(id uuid default gen_random_uuid(),client_id uuid references ca_clients);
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
for(const table of ['client_documents','exports','ca_document_requests','review_periods','workspace_members']){
 const id=await client();
 if(table==='workspace_members')await db.query("insert into workspace_members(workspace_id,user_id,role,client_id) values($1,$2,'client',$3)",[workspace,guest,id]);
 else if(table==='client_documents')await db.query('insert into client_documents(document_id,client_id) values(gen_random_uuid(),$1)',[id]);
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
console.log('PASS database client delete: manager success, foreign/client denial and all five dependency protections');
await db.close();
