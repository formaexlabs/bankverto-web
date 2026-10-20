import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';

// Load actual canonical helpers, rather than duplicating their access rules.
function functionSQL(filename, name) {
  const source=fs.readFileSync(`supabase/migrations/${filename}`,'utf8');
  const start=source.toLowerCase().indexOf(`create or replace function public.${name}(`);
  assert.ok(start>=0,`missing function ${name}`);
  const body=source.slice(start);
  const delimiter=/\bas\s+(\$[a-z0-9_]*\$)/i.exec(body);
  assert.ok(delimiter,`missing body for ${name}`);
  const end=body.indexOf(delimiter[1],delimiter.index+delimiter[0].length);
  assert.ok(end>=0,`unclosed body for ${name}`);
  return body.slice(0,body.indexOf(';',end+delimiter[1].length)+1);
}

const db=new PGlite({extensions:{pgcrypto}});
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema extensions;
    create extension pgcrypto with schema extensions;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function public.is_admin() returns boolean language sql stable as
      $$select coalesce(current_setting('test.admin',true),'false')='true'$$;
    create table billing_plans(id uuid primary key,family text,seat_limit integer);
    create table workspaces(id uuid primary key,owner_id uuid,workspace_type text,deleted_at timestamptz,plan_id uuid);
    create table workspace_members(workspace_id uuid,user_id uuid,role text,client_id uuid);
    create table documents(id uuid primary key,workspace_id uuid,uploaded_by uuid);
    create table client_documents(document_id uuid,client_id uuid);
    create table processing_jobs(id uuid primary key,workspace_id uuid,document_id uuid,status text);
    create function public.effective_workspace_plan(wid uuid) returns uuid language sql stable as
      $$select plan_id from public.workspaces where id=wid$$;
    grant usage on schema public,auth to authenticated;
    grant update(client_id) on workspace_members to authenticated;
    revoke update on workspace_members from authenticated;
  `);
  assert.equal((await db.query("select has_column_privilege('authenticated','workspace_members','client_id','UPDATE') as allowed")).rows[0].allowed,false,'existing table revoke already removes corresponding column privileges');
  const lifecycle='20261009063326_isolated_ca_workspace_lifecycle.sql';
  await db.exec(functionSQL(lifecycle,'is_workspace_member'));
  await db.exec(functionSQL(lifecycle,'is_ca_workspace_manager'));
  await db.exec(functionSQL('20261003102000_commercial_entitlement_hardening.sql','can_access_ca_document'));
  await db.exec(fs.readFileSync('supabase/migrations/20260926054000_processing_dispatch_tokens.sql','utf8'));
  const migration=fs.readFileSync('supabase/migrations/20261020121000_processing_dispatch_current_access.sql','utf8');
  await db.exec(migration);

  const owner=randomUUID(),uploader=randomUUID(),manager=randomUUID(),outsider=randomUUID();
  const practice=randomUUID(),personal=randomUUID(),plan=randomUUID(),client=randomUUID(),otherClient=randomUUID();
  const document=randomUUID(),job=randomUUID(),personalDoc=randomUUID(),personalJob=randomUUID();
  await db.query("insert into billing_plans values($1,'ca',3)",[plan]);
  await db.query("insert into workspaces values($1,$2,'ca',null,$3),($4,$2,'personal',null,null)",[practice,owner,plan,personal]);
  await db.query("insert into workspace_members values($1,$2,'user',$3),($1,$4,'admin',null)",[practice,uploader,client,manager]);
  await db.query('insert into documents values($1,$2,$3),($4,$5,$6)',[document,practice,uploader,personalDoc,personal,owner]);
  await db.query('insert into client_documents values($1,$2)',[document,client]);
  await db.query("insert into processing_jobs values($1,$2,$3,'failed'),($4,$5,$6,'queued')",[job,practice,document,personalJob,personal,personalDoc]);
  const asUser=async uid=>{
    await db.exec('reset role');
    await db.query("select set_config('test.uid',$1,false),set_config('test.admin','false',false)",[uid]);
    await db.exec('set role authenticated');
  };
  const mint=async(id=job)=>(await db.query('select prepare_processing_dispatch($1) as token',[id])).rows[0].token;
  const denied=async(message='processing_access_denied',id=job)=>assert.rejects(mint(id),new RegExp(message));

  await asUser(uploader);
  const token=await mint();
  assert.match(token,/^[0-9a-f]{64}$/,'current assigned original uploader may retry');
  assert.equal(await mint(),token,'authorized retries retain the durable token');
  await asUser(manager); assert.equal(await mint(),token,'current manager may delegate');
  await asUser(owner); assert.equal(await mint(),token,'actual CA owner may retry');
  assert.match(await mint(personalJob),/^[0-9a-f]{64}$/,'Personal Finance owner remains supported');
  await asUser(outsider); await denied(); await denied('processing_access_denied',personalJob);
  await asUser(''); await denied('authentication_required');

  await asUser(uploader);
  await db.exec('reset role');
  await db.query('update workspace_members set client_id=$1 where user_id=$2',[otherClient,uploader]);
  await db.exec('set role authenticated'); await denied();
  await db.exec('reset role');
  await db.query('update workspace_members set client_id=$1 where user_id=$2',[client,uploader]);
  await db.query('update documents set uploaded_by=$1 where id=$2',[owner,document]);
  await db.exec('set role authenticated'); await denied();
  await db.exec('reset role');
  await db.query('update documents set uploaded_by=$1 where id=$2',[uploader,document]);
  await db.query('update billing_plans set seat_limit=1 where id=$1',[plan]);
  await db.exec('set role authenticated'); await denied();
  await asUser(manager); await denied();
  await asUser(owner); assert.equal(await mint(),token,'downgrade preserves actual owner access');
  await asUser(outsider);
  await db.exec("select set_config('test.admin','true',false)");
  assert.equal(await mint(),token,'designated platform admin retains intentional access');

  await db.exec('reset role');
  await db.query('update billing_plans set seat_limit=3 where id=$1',[plan]);
  await db.query('delete from workspace_members where user_id=$1',[uploader]);
  await asUser(uploader); await denied();
  await asUser(owner); await db.exec('reset role');
  await db.query("update processing_jobs set status='processing' where id=$1",[job]);
  await db.exec('set role authenticated'); await denied('job_not_dispatchable');
  await db.exec('reset role');
  await db.query("update processing_jobs set status='failed' where id=$1",[job]);
  await db.query('update workspaces set deleted_at=now() where id=$1',[practice]);
  await db.exec('set role authenticated'); await denied('job_not_dispatchable');
  await db.exec('reset role');
  assert.equal((await db.query("select has_column_privilege('authenticated','workspace_members','client_id','UPDATE') as allowed")).rows[0].allowed,false);
  assert.equal((await db.query("select has_function_privilege('anon','prepare_processing_dispatch(uuid)','EXECUTE') as allowed")).rows[0].allowed,false);
  assert.equal((await db.query("select has_function_privilege('authenticated','validate_processing_dispatch(uuid,text)','EXECUTE') as allowed")).rows[0].allowed,false);
  console.log('PASS current dispatch authorization: owner, scoped uploader, manager, platform admin, downgrade, reassignment, removal, foreign caller, lifecycle and existing column lockdown');
} finally {
  await db.close();
}
