import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

// The RPC resolves "today" in IST, so build coverage from the same clock.
const ist=new Date(Date.now()+5.5*3600*1000);
const y=ist.getUTCFullYear(),m=ist.getUTCMonth()+1;
const curFy=m>=4?y:y-1;
const iso=(d)=>d.toISOString().slice(0,10);
const through=iso(new Date(Date.UTC(y,m-1,0)));
const months=[];
for(let i=0;i<12;i++){
 const s=new Date(Date.UTC(curFy,3+i,1)),e=new Date(Date.UTC(curFy,4+i,0));
 if(iso(e)>through)break;
 months.push({start:iso(s),end:iso(e)});
}

const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table workspaces(id uuid primary key,owner_id uuid,workspace_type text);
 create table financial_accounts(id uuid primary key,workspace_id uuid,name text,account_type text default 'bank',currency text default 'INR',active boolean default true);
 create table documents(id uuid primary key default gen_random_uuid(),workspace_id uuid,financial_account_id uuid,status text,review_period_start date,review_period_end date,statement_metadata jsonb,created_at timestamptz default now());
 create function public.is_workspace_member(ws uuid) returns boolean language sql stable as $$select exists(select 1 from public.workspaces where id=ws and owner_id=auth.uid())$$;`);
 const migration=fs.readFileSync('database/supabase/migrations/20261219150000_personal_account_balance_overview.sql','utf8');
 await db.exec(migration);

 const owner=randomUUID(),other=randomUUID(),ws=randomUUID(),foreignWs=randomUUID(),caWs=randomUUID();
 for(const [id,user,type] of [[ws,owner,'personal'],[foreignWs,other,'personal'],[caWs,owner,'ca']])await db.query('insert into workspaces values($1,$2,$3)',[id,user,type]);
 const account=async(workspace,name,{currency='INR',active=true}={})=>{const id=randomUUID();await db.query('insert into financial_accounts(id,workspace_id,name,currency,active) values($1,$2,$3,$4,$5)',[id,workspace,name,currency,active]);return id;};
 const doc=async(workspace,acct,start,end,meta,status='completed')=>db.query('insert into documents(workspace_id,financial_account_id,status,review_period_start,review_period_end,statement_metadata) values($1,$2,$3,$4,$5,$6)',[workspace,acct,status,start,end,meta===null?null:JSON.stringify(meta)]);
 const good=(closing,extra={})=>({currency:'INR',closing_balance:closing,closing_balance_check:'matched',net_change_check:'matched',...extra});
 const call=async(workspace)=>(await db.query('select get_personal_account_balances($1) result',[workspace])).rows[0].result;
 const asUser=(u)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[u||'']);

 // A: full coverage except one month; verified closing balance on the latest statement.
 const a=await account(ws,'A account');
 if(months.length>=2){
  const skip=0;
  months.forEach((month,i)=>{if(i!==skip)return;});
  for(const [i,month] of months.entries()){
   if(i===skip)continue;
   await doc(ws,a,month.start,month.end,good(i===months.length-1?'1234.50':'1.00'));
  }
 }else await doc(ws,a,'2025-04-01','2025-04-30',good('1234.50'));
 // B: two statements end on the same day with different closing balances.
 const b=await account(ws,'B tie');
 await doc(ws,b,'2025-01-01','2025-01-31',good('10.00'));
 await doc(ws,b,'2025-01-01','2025-01-31',good('11.00'));
 // C: statement currency differs from the account currency.
 const c=await account(ws,'C currency');
 await doc(ws,c,'2025-02-01','2025-02-28',good('5.00',{currency:'USD'}));
 // D: matched closing but no net-change proof: shown, not verified. E: pending review rows: no balance.
 const d=await account(ws,'D unverified');
 await doc(ws,d,'2025-03-01','2025-03-31',{currency:'INR',closing_balance:'99.99',closing_balance_check:'matched'});
 const e=await account(ws,'E pending');
 await doc(ws,e,'2025-03-01','2025-03-31',good('77.00',{review_pending_count:2}));
 // F: no statements. G: inactive. H: foreign workspace. I: non-completed statement ignored.
 const f=await account(ws,'F empty');
 await account(ws,'G inactive',{active:false});
 const foreign=await account(foreignWs,'Foreign');await doc(foreignWs,foreign,'2025-01-01','2025-01-31',good('1.00'));
 const i=await account(ws,'I processing');
 await doc(ws,i,'2025-01-01','2025-01-31',good('1.00'),'processing');
 // J: stated-label period fallback, legacy reconciliation endpoints and unknown-period counting.
 const j=await account(ws,'J legacy');
 await doc(ws,j,null,null,{currency:'INR',period_source:'statement_label',period_start:'2025-06-01',period_end:'2025-06-30',balance_reconciliation:{printed_order:'ascending',opening:'10.00',closing:'25.5000'}});
 await doc(ws,j,null,null,{currency:'INR'});
 await doc(ws,j,null,null,{currency:'INR',period_source:'statement_label',period_start:'2025-02-30',period_end:'2025-02-30'});
 // K: model-extracted statements never revive reconciled endpoints.
 const k=await account(ws,'K model');
 await doc(ws,k,'2025-06-01','2025-06-30',{currency:'INR',verification:'model_extracted',balance_reconciliation:{printed_order:'ascending',opening:'1',closing:'2'}});

 await asUser(owner);
 const rows=await call(ws);
 const byName=Object.fromEntries(rows.map(r=>[r.name,r]));
 assert.deepEqual(rows.map(r=>r.name),[...rows.map(r=>r.name)].sort((x,y)=>x<y?-1:1),'ordered by account name');
 assert(!('G inactive' in byName)&&!('Foreign' in byName),'inactive and foreign accounts are not returned');
 assert.equal(rows.length,9);

 if(months.length>=2){
  assert.equal(byName['A account'].balance,'1234.50');
  assert.equal(byName['A account'].verified,true);
  assert.equal(byName['A account'].date,months.at(-1).end);
  assert.equal(byName['A account'].missingPeriods,1,'exactly the skipped month is missing');
  assert.equal(byName['A account'].unknownPeriods,0);
  assert.equal(byName['F empty'].missingPeriods,months.length,'no statements: every month through last month is missing');
 }
 assert.equal(byName['B tie'].balance,null);assert.equal(byName['B tie'].date,'2025-01-31');assert.equal(byName['B tie'].verified,false);
 assert.equal(byName['C currency'].balance,null);assert.equal(byName['C currency'].date,'2025-02-28');
 assert.equal(byName['D unverified'].balance,'99.99');assert.equal(byName['D unverified'].verified,false);
 assert.equal(byName['E pending'].balance,null);
 assert.equal(byName['F empty'].balance,null);assert.equal(byName['F empty'].date,null);assert.equal(byName['F empty'].unknownPeriods,0);
 assert.equal(byName['I processing'].date,null,'only completed statements count');
 assert.equal(byName['J legacy'].balance,'25.5000','legacy reconciliation supplies the closing balance; undated statements never tie with the latest');
 assert.equal(byName['J legacy'].verified,true);
 assert.equal(byName['J legacy'].date,'2025-06-30','stated-label period is used when no review period exists');
 assert.equal(byName['J legacy'].unknownPeriods,2,'a statement with no period and one with an impossible stated date are unknown');
 assert.equal(byName['K model'].balance,null);
 assert(rows.every(r=>r.truncated===false));

 // A legacy reconciliation on its own supplies the closing balance and its matched checks.
 const j2=await account(ws,'L reconciled');
 await doc(ws,j2,'2025-07-01','2025-07-31',{currency:'INR',balance_reconciliation:{printed_order:'ascending',opening:'10.00',closing:'25.5000'}});
 const l=(await call(ws)).find(r=>r.name==='L reconciled');
 assert.equal(l.balance,'25.5000');assert.equal(l.verified,true);

 // Access control: only the Personal workspace owner may read.
 await assert.rejects(()=>call(foreignWs),/workspace_access_denied/);
 await assert.rejects(()=>call(caWs),/workspace_access_denied/,'CA workspaces are not served');
 await assert.rejects(()=>call(randomUUID()),/workspace_access_denied/);
 await asUser(other);
 await assert.rejects(()=>call(ws),/workspace_access_denied/,'another user cannot read this workspace');
 await asUser('');
 await assert.rejects(()=>call(ws),/authentication_required/);

 // More than 100 active accounts: unavailable rather than a partial list.
 await asUser(owner);
 for(let n=0;n<95;n++)await account(ws,'Bulk '+String(n).padStart(3,'0'));
 assert.equal(await call(ws),null);

 // The helper is not callable by browser roles.
 const acl=(await db.query("select has_function_privilege('authenticated','public.get_personal_account_balances(uuid)','execute') as ok,has_function_privilege('anon','public.get_personal_account_balances(uuid)','execute') as anon,has_function_privilege('authenticated','public.statement_safe_date(text)','execute') as helper")).rows[0];
 assert.deepEqual(acl,{ok:true,anon:false,helper:false});
 console.log('PASS personal account balance overview: agreed latest balance, verification, period counts, scope and ACLs');
}finally{await db.close();}
