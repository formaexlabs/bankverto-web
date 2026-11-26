import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const migrations='database/supabase/migrations/';
const owner=randomUUID(),other=randomUUID(),personal=randomUUID(),ca=randomUUID(),foreign=randomUUID();
try{
 await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
  create table public.documents(id uuid primary key,workspace_id uuid,owner_id uuid,status text,statement_metadata jsonb);
  create table public.processing_jobs(id uuid,document_id uuid,workspace_id uuid);
  create table public.transactions(document_id uuid,workspace_id uuid,statement_sequence int,transaction_date date,currency text,direction text,amount numeric(20,4),running_balance numeric(20,4));
  alter table public.documents enable row level security; alter table public.transactions enable row level security;
  grant select on public.documents,public.transactions to authenticated;
  create policy doc_scope on public.documents for select to authenticated using(owner_id=auth.uid());
  create policy rows_scope on public.transactions for select to authenticated using(exists(select 1 from public.documents d where d.id=document_id and d.workspace_id=transactions.workspace_id));
 `);
 await db.exec(readFileSync(migrations+readdirSync(migrations).find(name=>name.endsWith('_preserve_native_statement_balance_evidence.sql')),'utf8'));
 for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,'public.get_statement_balance_advisory(uuid)','execute') as allowed",[role])).rows[0].allowed,role==='authenticated');
 for(const [id,who] of [[personal,owner],[ca,owner],[foreign,other]])await db.query("insert into documents values($1,$1,$2,'completed','{}')",[id,who]);
 await db.query("insert into transactions values($1,$1,1,'2026-11-01','KWD','credit',10.0001,100.0001),($1,$1,2,'2026-11-02','KWD','debit',1.0001,null)",[personal]);
 await db.query("insert into transactions values($1,$1,1,'2026-11-02','KWD','debit',1.0001,99.0000),($1,$1,2,'2026-11-01','KWD','credit',10.0001,100.0001)",[ca]);
 await db.query("insert into transactions values($1,$1,1,'2026-11-01','KWD','credit',1,2)",[foreign]);
 async function get(id,who=owner){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[who]);await db.exec('set role authenticated');try{return (await db.query('select public.get_statement_balance_advisory($1) as value',[id])).rows[0].value;}finally{await db.exec('reset role');}}
 assert.deepEqual(await get(personal),{opening:'90.0000',closing:'99.0000',currency:'KWD',basis:'single_running_balance'});
 assert.deepEqual(await get(ca),{opening:'90.0000',closing:'99.0000',currency:'KWD',basis:'full_running_balance'});
 assert.equal(await get(foreign),null);assert.equal(await get(personal,''),null);
 await db.query("update transactions set running_balance=null where document_id=$1",[personal]);
 assert.equal(await get(personal),null);
 await db.query("update documents set statement_metadata='{\"closing_balance\":\"99.0000\",\"currency\":\"KWD\"}' where id=$1",[personal]);
 assert.deepEqual(await get(personal),{opening:'90.0000',closing:'99.0000',currency:'KWD',basis:'statement_endpoint'});
 await db.query("update transactions set running_balance=101.0001 where document_id=$1 and statement_sequence=1",[personal]);assert.equal(await get(personal),null);
 await db.query("update transactions set running_balance=100.0001 where document_id=$1 and statement_sequence=1",[personal]);
 await db.query("update documents set statement_metadata='{\"opening_balance_check\":\"ambiguous\"}' where id=$1",[personal]);assert.equal(await get(personal),null);
 await db.query("update documents set statement_metadata='{}' where id=$1",[personal]);
 await db.query("update transactions set transaction_date='2026-11-01' where document_id=$1",[personal]);assert.equal(await get(personal),null);
 await db.query("update transactions set statement_sequence=3 where document_id=$1 and statement_sequence=2",[personal]);assert.equal(await get(personal),null);
 await db.query("delete from transactions where document_id=$1",[personal]);
 await db.query("insert into transactions select $1::uuid,$1::uuid,n,date '2026-01-01'+(n/100)::int,'KWD','credit',1.0001,case when n in (1,10001) then 100+n*1.0001 end from generate_series(1,10001) n",[personal]);
 assert.deepEqual(await get(personal),{opening:'100.0000',closing:'10102.0001',currency:'KWD',basis:'partial_running_balance'});
 assert.equal((await db.query("select statement_metadata from documents where id=$1",[personal])).rows[0].statement_metadata.opening_balance,undefined);
 console.log('PASS statement balance advisory: authenticated RLS, personal/CA fixtures, exact sparse/descending/endpoint calculations, ambiguity rejection and 10,001-row native ledger');
}finally{await db.close();}
