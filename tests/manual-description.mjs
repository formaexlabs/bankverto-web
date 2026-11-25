import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const owner='30000000-0000-4000-8000-000000000001',manager='30000000-0000-4000-8000-000000000002',outsider='30000000-0000-4000-8000-000000000003';
const personal='20000000-0000-4000-8000-000000000001',ca='20000000-0000-4000-8000-000000000002',doc='10000000-0000-4000-8000-000000000001',caDoc='10000000-0000-4000-8000-000000000002',tx='40000000-0000-4000-8000-000000000001',caTx='40000000-0000-4000-8000-000000000002';
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.user',true),'')::uuid$$;
create table public.workspaces(id uuid primary key,owner_id uuid,workspace_type text,created_at timestamptz default now());
create table public.documents(id uuid primary key,workspace_id uuid,status text,locked boolean default false);
create table public.categories(id uuid,workspace_id uuid,name text);
create table public.transactions(
 id uuid primary key,document_id uuid,workspace_id uuid,transaction_date date,value_date date,transaction_time text,bank_reference text,
 running_balance numeric,statement_sequence integer,source_page integer,source_row integer,merchant_name text,merchant_name_source text,
 merchant_name_confidence numeric,merchant_name_incomplete boolean,merchant_raw text,description text,amount numeric,currency text,
 direction text,confidence numeric,review_required boolean,category_id uuid,category_source text,category_confidence numeric,
 category_review_required boolean,category_rationale text,transaction_label text,transaction_type text,payment_rail text,identity_type text
);
create table public.ca_clients(id uuid,workspace_id uuid);
create table public.client_documents(document_id uuid,client_id uuid);
create table public.workspace_members(workspace_id uuid,user_id uuid,client_id uuid);
create table public.ca_ledger_mappings(workspace_id uuid,category_id uuid,ledger_account text,tax_code text);
create table public.exports(id uuid primary key default gen_random_uuid(),workspace_id uuid,requested_by uuid,format text,status text,from_date date,to_date date,client_id uuid,expires_at timestamptz,row_count integer);
create table public.export_snapshot_rows(export_id uuid,ordinal bigint,payload jsonb);
create function public.is_admin() returns boolean language sql stable as $$select false$$;
create function public.is_ca_workspace_manager(uuid) returns boolean language sql stable as $$select exists(select 1 from workspaces where id=$1 and workspace_type='ca' and owner_id=auth.uid())$$;
create function public.has_plan_feature(uuid,uuid,text) returns boolean language sql stable as $$select coalesce(current_setting('test.plan',true),'')='yes'$$;
create function public.consume_api_quota(text) returns boolean language sql as $$select true$$;
alter table documents enable row level security;alter table transactions enable row level security;
create policy doc_access on documents for select to authenticated using(exists(select 1 from workspaces w where w.id=workspace_id and w.owner_id=auth.uid()));
create policy tx_access on transactions for select to authenticated using(exists(select 1 from documents d where d.id=document_id));
grant usage on schema public,auth to authenticated;grant select on workspaces,documents,transactions to authenticated;
insert into workspaces(id,owner_id,workspace_type) values('${personal}','${owner}','personal'),('${ca}','${manager}','ca');
insert into documents(id,workspace_id,status) values('${doc}','${personal}','completed'),('${caDoc}','${ca}','completed');
insert into transactions(id,document_id,workspace_id,transaction_date,statement_sequence,merchant_raw,description,amount,running_balance,currency,direction,transaction_label,transaction_type,review_required)
values('${tx}','${doc}','${personal}','2026-11-01',1,'ORIGINAL BANK TEXT','Historic extraction',9007199254740.11,9007199254740.11,'INR','credit','Automatic label','transfer',true),
('${caTx}','${caDoc}','${ca}','2026-11-01',1,'CA ORIGINAL','CA extraction',1.25,1.25,'INR','credit','CA automatic','transfer',true);
-- Model the live statement-lock trigger contract without reading any production rows.
create function public.test_guard() returns trigger language plpgsql as $$begin if exists(select 1 from public.documents where id=old.document_id and locked) then raise exception 'review_period_locked'; end if; return new; end;$$;
create trigger guard_review before update on public.transactions for each row execute function public.test_guard();
`);
const files=fs.readdirSync('database/supabase/migrations').filter(n=>n.endsWith('_manual_transaction_descriptions.sql'));
assert.equal(files.length,1);
await db.exec(fs.readFileSync('database/supabase/migrations/'+files[0],'utf8'));
const login=async user=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('test.user',$1,false),set_config('test.plan','yes',false)",[user]);};
const edit=(id,patch)=>db.query('select public.update_transaction_review($1,$2::jsonb) as result',[id,JSON.stringify(patch)]);
await login(owner);
const custom='Reviewed transaction: groceries';
let v=(await edit(tx,{manual_description:'  '+custom+'  '})).rows[0].result;
assert.equal(v.manual_description,custom);assert.equal(v.description,'Historic extraction');assert.equal(v.merchant_raw,'ORIGINAL BANK TEXT');assert.equal(v.transaction_label,'Automatic label');assert.equal(v.review_required,true);
for(const value of ['', '   ', 42, {}, 'x'.repeat(2001)])await assert.rejects(edit(tx,{manual_description:value}),/invalid_description/);
await assert.rejects(edit(tx,{amount:'2'}),/invalid_transaction_patch/);
await assert.rejects(edit(caTx,{manual_description:'unauthorized'}),/transaction_access_denied/);
const searched=(await db.query("select search_personal_transactions(1,100,'Reviewed transaction') as result")).rows[0].result;
assert.equal(searched.count,1);assert.equal(searched.rows[0].manual_description,custom);
for(const feature of ['csv_export','xlsx_export','json_export']){
 const out=(await db.query('select export_statement_transaction_snapshot($1,$2) result',[doc,feature])).rows[0].result;
 assert.equal(out[0].manual_description,custom);assert.equal(out[0].merchant_raw,'ORIGINAL BANK TEXT');assert.equal(out[0].amount,'9007199254740.11');
}
const exp=(await db.query("select prepare_transaction_export($1,'csv') id",[personal])).rows[0].id;
await db.exec('reset role');
let snapshot=(await db.query('select payload from export_snapshot_rows where export_id=$1',[exp])).rows[0].payload;
assert.equal(snapshot.transaction_label,custom);assert.equal(snapshot.manual_description,custom);assert.equal(snapshot.amount,'9007199254740.11');
await db.query('update documents set locked=true where id=$1',[doc]);await login(owner);
await assert.rejects(edit(tx,{manual_description:'Blocked'}),/review_period_locked/);
await db.exec('reset role');await db.query('update documents set locked=false where id=$1',[doc]);await login(owner);
v=(await edit(tx,{manual_description:null})).rows[0].result;
assert.equal(v.manual_description,null);assert.equal(v.transaction_label,'Automatic label');assert.equal(v.description,'Historic extraction');
await login(manager);assert.equal((await edit(caTx,{manual_description:'CA checked'})).rows[0].result.manual_description,'CA checked');
await assert.rejects(edit(tx,{manual_description:'unauthorized'}),/transaction_access_denied/);
const caExport=(await db.query("select export_statement_transaction_snapshot($1,'csv_export') result",[caDoc])).rows[0].result;
assert.equal(caExport[0].manual_description,'CA checked');
await login(outsider);await assert.rejects(edit(tx,{manual_description:'unauthorized'}),/transaction_access_denied/);
await db.exec('reset role;set role anon');await assert.rejects(edit(tx,{manual_description:'unauthorized'}),/permission denied/);
await db.close();console.log('PASS manual descriptions: personal/CA scope, original and exact financial fields, search, all statement export formats, background snapshot, reset, validation and locked-period guards');
