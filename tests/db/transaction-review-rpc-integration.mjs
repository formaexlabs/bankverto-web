import assert from 'node:assert/strict';
import {createStatementWorkersAi,DESCRIPTION_PRIMARY_MODEL,DESCRIPTION_FALLBACK_MODEL} from '../../lib/processing/workers-ai.mjs';
import {runSemanticBatches} from '../../lib/processing/semantic-batches.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const directory='database/supabase/migrations/';
const migration=readdirSync(directory).find(n=>n.endsWith('_transaction_review_provenance.sql'));
assert.ok(migration);
const source='a'.repeat(64);
const personal=randomUUID(),ca=randomUUID(),owner=randomUUID(),caOwner=randomUUID(),outsider=randomUUID(),category=randomUUID();
const rpc='select public.update_transaction_review($1,$2::jsonb) result';
const save='select public.save_statement_category_suggestions($1,$2,$3::jsonb) saved';
const finalize='select public.finalize_cloudflare_statement_checkpoints($1,$2,$3,$4,$5,$6) count';
try{
  await db.exec(`
  create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;
  create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
  grant usage on schema auth to authenticated,service_role;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create type public.transaction_direction as enum('credit','debit');
  create table workspaces(id uuid primary key,workspace_type text,owner_id uuid);
  create table categories(id uuid primary key,workspace_id uuid,name text,kind text);
  create table documents(id uuid primary key,uploaded_by uuid,workspace_id uuid,source_sha256 text,status text,password_required boolean,error_code text,error_message text,extracted_at timestamptz,extraction_engine text,extraction_version text,processing_version text,extraction_pipeline_version text,statement_metadata jsonb,page_count int,locked boolean default false);
  create table document_processing_consents(document_id uuid references documents(id),user_id uuid,notice_version text,primary key(document_id,user_id,notice_version),constraint document_processing_consents_notice_version_check check(notice_version in ('2026-11-22-groq-vision-6')));
  create function public.is_workspace_member(w uuid) returns boolean language sql as $$select exists(select 1 from public.workspaces where id=w and owner_id=auth.uid())$$;
  create function public.can_access_ca_document(d uuid) returns boolean language sql as $$select exists(select 1 from public.documents where id=d and public.is_workspace_member(workspace_id))$$;
  create function public.prepare_statement_upload(d uuid,w uuid,f text,m text,b bigint,s text,c uuid,r uuid) returns jsonb language plpgsql as $$begin if not public.is_workspace_member(w) then raise exception 'access_denied';end if;insert into documents(id,workspace_id,uploaded_by,source_sha256,status) values(d,w,auth.uid(),s,'uploading') on conflict(id) do nothing;return jsonb_build_object('documentId',d);end$$;
  create table processing_jobs(id uuid primary key,document_id uuid,workspace_id uuid,status text,worker_id text,lease_until timestamptz,stage text,progress int,completed_at timestamptz,error_code text,error_message text,input_secret_ciphertext text,input_secret_nonce text,input_secret_expires_at timestamptz);
  create table processing_chunks(job_id uuid,document_id uuid,workspace_id uuid,status text,progress int,page_start int,page_end int,chunk_index int,checkpoint jsonb);
  create table transactions(id uuid primary key default gen_random_uuid(),document_id uuid,workspace_id uuid,transaction_date date,value_date date,transaction_time text,bank_reference text,running_balance numeric,statement_sequence int,merchant_raw text,merchant_name text,merchant_name_source text,merchant_name_confidence numeric,merchant_name_incomplete boolean,description text,amount numeric,currency text,direction public.transaction_direction,category_id uuid,category_source text,category_confidence numeric,category_review_required boolean,category_rationale text,confidence numeric,source_page int,source_row int,review_required boolean,transaction_type text,transaction_label text,payment_rail text,identity_type text,recurring boolean,subscription boolean,duplicate_candidate boolean,ai_confidence numeric,ai_provider text,ai_model text,processing_version text,extraction_pipeline_version text,manual_description text);
  create function public.is_admin() returns boolean language sql as $$select false$$;
  create function public.is_ca_workspace_manager(w uuid) returns boolean language sql as $$select exists(select 1 from public.workspaces where id=w and workspace_type='ca' and owner_id=auth.uid())$$;
  create function public.assert_financial_document_unlocked(d uuid) returns void language plpgsql as $$begin if exists(select 1 from public.documents where id=d and locked) then raise exception 'document_locked';end if;end$$;
  create function public.enforce_document_page_quota(uuid,integer) returns void language plpgsql as $$begin end$$;
  create function public.keep_uncategorized_transactions_under_review() returns trigger language plpgsql as $$begin if new.category_review_required then new.review_required:=true;end if;return new;end$$;
  create trigger zz_require_category_before_review before insert or update of review_required,category_id,category_review_required on public.transactions for each row execute function public.keep_uncategorized_transactions_under_review();
  create function public.update_transaction_review(p_transaction_id uuid,p_patch jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
  create function public.save_statement_category_suggestions(p_document_id uuid,p_source_sha256 text,p_proposals jsonb) returns integer language sql as $$select 0$$;
  revoke all on function public.update_transaction_review(uuid,jsonb) from public,anon;
  grant execute on function public.update_transaction_review(uuid,jsonb) to authenticated,service_role;
  revoke all on function public.save_statement_category_suggestions(uuid,text,jsonb) from public,anon,authenticated;
  grant execute on function public.save_statement_category_suggestions(uuid,text,jsonb) to service_role;
  grant select,update on documents,processing_jobs to service_role;
  grant select,update on document_processing_consents to service_role;
  grant select on workspaces,processing_chunks,categories to service_role;
  grant select,update on transactions to service_role;
  grant select on transactions to authenticated;
  `);
  await db.exec(readFileSync('tests/db/fixtures/functions/finalize_document_processing.sql','utf8'));
  await db.exec(readFileSync(directory+'20261124134449_finalize_cloudflare_statement_checkpoints.sql','utf8'));
  await db.query("insert into workspaces values($1,'personal',$2),($3,'ca',$4)",[personal,owner,ca,caOwner]);
  await db.query("insert into categories values($1,null,'Interest Income','income')",[category]);
  const old=randomUUID();
  await db.query("insert into transactions(id,workspace_id,review_required,category_review_required) values($1,$2,true,true)",[old,personal]);
  await db.exec(readFileSync(directory+migration,'utf8'));
  for(const role of ['anon','authenticated','service_role']){
    for(const name of ['finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb)','save_statement_category_suggestions(uuid,text,jsonb)','update_transaction_review(uuid,jsonb)']){
      const allowed=(await db.query('select has_function_privilege($1,$2,$3) allowed',[role,'public.'+name,'execute'])).rows[0].allowed;
      assert.equal(allowed,role==='service_role'||(role==='authenticated'&&name.startsWith('update_transaction_review')));
    }
  }
  assert.equal((await db.query("select has_table_privilege('authenticated','public.transactions','update') allowed")).rows[0].allowed,false);
  const state=async id=>(await db.query('select review_required,category_review_required,non_category_review_required,amount::text as amount,description,category_source from transactions where id=$1',[id])).rows[0];
  const flags=async(id,all,cat,independent)=>{const row=await state(id);assert.deepEqual([row.review_required,row.category_review_required,row.non_category_review_required],[all,cat,independent]);};
  const asUser=async user=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role authenticated');};
  const make=async(workspace,financial={})=>{
    const doc=randomUUID(),job=randomUUID(),worker='cloudflare-vision:'+randomUUID();
    await db.exec('reset role');
    await db.query("insert into documents(id,workspace_id,source_sha256,status) values($1,$2,$3,'processing')",[doc,workspace,source]);
    await db.query("insert into processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until) values($1,$2,$3,'processing',$4,now()+interval '10 minutes')",[job,doc,workspace,worker]);
    await db.query("insert into processing_chunks values($1,$2,$3,'completed',100,1,1,0,$4::jsonb)",[job,doc,workspace,JSON.stringify({version:'gemma-page-v1',nonce:'a'.repeat(16),ciphertext:'b'.repeat(30)})]);
    const rows=[{date:'2026-11-01',description:'Savings interest credited',direction:'credit',amount:'1.0001',balance:null,currency:'KWD',page:1,pageRow:1}];
    await db.exec('set role service_role');
    assert.equal((await db.query(finalize,[job,worker,source,1,JSON.stringify(rows),JSON.stringify({model:'cf/google/gemma-4-26b-a4b-it',currency:'KWD',...financial})])).rows[0].count,1);
    await db.exec('reset role');
    const tx=(await db.query('select id from transactions where document_id=$1',[doc])).rows[0].id;
    assert.equal((await db.query("select statement_metadata->>'verification' as v from documents where id=$1",[doc])).rows[0].v,'model_extracted');
    return {doc,tx};
  };
  const suggest=async(doc)=>{await db.exec('reset role;set role service_role');const count=(await db.query(save,[doc,source,JSON.stringify([{sequence:1,category:'Interest Income',evidence:'Savings interest credited',title:'Savings interest credited',confidence:0.95}])])).rows[0].saved;await db.exec('reset role');return count;};
  const a=await make(personal);
  await flags(a.tx,true,true,false);
  assert.equal(await suggest(a.doc),1);
  await flags(a.tx,false,false,false);
  assert.equal((await state(a.tx)).amount,'1.0001');
  assert.equal((await state(a.tx)).description,'Savings interest credited');
  assert.equal(await suggest(a.doc),0);
  const b=await make(personal);
  await asUser(owner);
  await db.query(rpc,[b.tx,JSON.stringify({review_required:true})]);
  assert.equal(await suggest(b.doc),1);
  await flags(b.tx,true,false,true);
  const c=await make(ca);
  await flags(c.tx,true,true,true);
  assert.equal(await suggest(c.doc),1);
  await flags(c.tx,true,true,true);
  const d=await make(personal,{net_change_check:'mismatch'});
  assert.equal(await suggest(d.doc),1);
  await flags(d.tx,true,false,true);
  await asUser(outsider);
  await assert.rejects(db.query(rpc,[b.tx,JSON.stringify({review_required:false})]),/transaction_access_denied/);
  await asUser(owner);
  await assert.rejects(db.query(rpc,[c.tx,JSON.stringify({review_required:false})]),/transaction_access_denied/);
  await db.query(rpc,[b.tx,JSON.stringify({manual_description:'My interest'})]);
  await db.exec('reset role');
  await flags(b.tx,true,false,true);
  await asUser(owner);
  await db.query(rpc,[b.tx,JSON.stringify({review_required:false})]);
  await db.exec('reset role');
  await flags(b.tx,false,false,false);
  await asUser(caOwner);
  await db.query(rpc,[c.tx,JSON.stringify({category_id:category,review_required:false})]);
  await db.exec('reset role');
  await flags(c.tx,false,false,false);
  await db.query('update transactions set category_review_required=false where id=$1',[old]);
  await flags(old,true,false,null);
  // Run the current legacy consent RPC before installing the dormant foundation.
  const legacyConsent=readFileSync(directory+'20261122051902_groq_statement_vision.sql','utf8').split('-- Finalize model-extracted rows')[0];
  await db.exec(legacyConsent);
  const uploadSignature='public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid)';
  const uploadDefinition=async()=>(await db.query('select pg_get_functiondef($1::regprocedure) definition',[uploadSignature])).rows[0].definition;
  const beforeUpload=await uploadDefinition();
  const findMigration=suffix=>{const matches=readdirSync(directory).filter(n=>n.endsWith(suffix));assert.equal(matches.length,1);return directory+matches[0];};
  await db.exec(readFileSync(findMigration('_semantic_enrichment_foundation.sql'),'utf8'));
  assert.equal(await uploadDefinition(),beforeUpload,'dormant migration must not replace the legacy upload RPC');
  assert.equal((await db.query("select to_regprocedure('public.get_statement_semantic_status(uuid)') is null as absent")).rows[0].absent,true);
  assert.equal((await db.query("select count(*)::int as n from pg_trigger where tgname='wake_semantics_for_new_row'")).rows[0].n,0);
  for(const table of ['statement_semantic_dispatch','statement_semantic_ai_attempts']){
    assert.equal((await db.query('select relrowsecurity from pg_class where oid=$1::regclass',['public.'+table])).rows[0].relrowsecurity,true);
    for(const role of ['anon','authenticated'])for(const privilege of ['select','insert','update','delete'])
      assert.equal((await db.query('select has_table_privilege($1,$2,$3) allowed',[role,'public.'+table,privilege])).rows[0].allowed,false);
  }
  for(const name of ['claim_statement_semantic_batch(uuid,uuid)','save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb)','lease_statement_semantic_dispatch(uuid)','start_statement_semantic_dispatch(uuid,uuid)','finish_statement_semantic_dispatch(uuid,uuid,text)','statement_semantic_consent_valid(uuid)'])
    for(const role of ['anon','authenticated','service_role'])
      assert.equal((await db.query('select has_function_privilege($1,$2,$3) allowed',[role,'public.'+name,'execute'])).rows[0].allowed,role==='service_role');
  const stagedUpload="select public.prepare_consented_statement_upload($1,$2,'synthetic.pdf','application/pdf',100::bigint,$3,$4,null,null)";
  for(const [workspace,user] of [[personal,owner],[ca,caOwner]]){
    await asUser(user);
    const regular=randomUUID(),forged=randomUUID();
    await db.query(stagedUpload,[regular,workspace,source,'2026-11-22-groq-vision-6']);
    await assert.rejects(db.query(stagedUpload,[forged,workspace,source,'2026-11-25-unified-semantic-1']),/processing_notice_required/);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int n from documents where id=$1',[forged])).rows[0].n,0);
    assert.deepEqual((await db.query('select notice_version from document_processing_consents where document_id=$1',[regular])).rows.map(r=>r.notice_version),['2026-11-22-groq-vision-6']);
  }
  assert.equal((await db.query('select count(*)::int n from statement_semantic_dispatch')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from statement_semantic_ai_attempts')).rows[0].n,0);
  await db.exec('set role service_role');
  assert.equal((await db.query('select public.lease_statement_semantic_dispatch(null) result')).rows[0].result,null);
  await db.exec('reset role');
  console.log('PASS dormant foundation: legacy upload RPC unchanged, both workspace uploads retain original notice, expanded notice rejected, no public/authenticated semantic RPC or table access, zero dispatches and claims');
  // Activate only in the disposable test DB to exercise the complete workflow.
  await db.exec(readFileSync(findMigration('_enable_unified_semantic_enrichment.sql'),'utf8'));
  // Actual upload-consent RPC, isolated upload preparation fixture.
  const uploadConsent="select public.prepare_consented_statement_upload($1,$2,'synthetic.pdf','application/pdf',100::bigint,$3,$4,null,null)";
  const ordinaryUpload=randomUUID(),optedUpload=randomUUID(),caUpload=randomUUID();
  await asUser(owner);
  await db.query(uploadConsent,[ordinaryUpload,personal,source,'2026-11-22-groq-vision-6']);
  await db.query(uploadConsent,[optedUpload,personal,source,'2026-11-25-unified-semantic-1']);
  await db.query(uploadConsent,[optedUpload,personal,source,'2026-11-25-unified-semantic-1']);
  await asUser(outsider);
  await assert.rejects(db.query(uploadConsent,[randomUUID(),personal,source,'2026-11-25-unified-semantic-1']),/access_denied/);
  await asUser(caOwner);
  await db.query(uploadConsent,[caUpload,ca,source,'2026-11-25-unified-semantic-1']);
  await db.exec('reset role');
  const versions=async id=>(await db.query('select notice_version from document_processing_consents where document_id=$1 order by notice_version',[id])).rows.map(r=>r.notice_version);
  assert.deepEqual(await versions(ordinaryUpload),['2026-11-22-groq-vision-6']);
  assert.deepEqual(await versions(optedUpload),['2026-11-22-groq-vision-6','2026-11-25-unified-semantic-1']);
  assert.deepEqual(await versions(caUpload),['2026-11-22-groq-vision-6','2026-11-25-unified-semantic-1']);
  assert.equal((await db.query("select has_function_privilege('anon','public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid)','execute') allowed")).rows[0].allowed,false);
  const dispatchState=async id=>(await db.query('select state,dispatch_id from statement_semantic_dispatch where document_id=$1',[id])).rows[0]??null;
  assert.equal(await dispatchState(ordinaryUpload),null);
  assert.equal((await dispatchState(optedUpload)).state,'pending');
  assert.equal((await dispatchState(caUpload)).state,'pending');
  const leaseDispatch=async id=>(await db.query('select public.lease_statement_semantic_dispatch($1) result',[id])).rows[0].result;
  const startDispatch=async(id,token)=>(await db.query('select public.start_statement_semantic_dispatch($1,$2) result',[id,token])).rows[0].result;
  const finishDispatch=async(id,token,outcome)=>(await db.query('select public.finish_statement_semantic_dispatch($1,$2,$3) result',[id,token,outcome])).rows[0].result;
  assert.equal(await leaseDispatch(optedUpload),null,'cannot dispatch an uncompleted upload');
  await db.query("update documents set status='completed',extracted_at=now() where id=$1",[optedUpload]);
  await db.query("insert into processing_jobs(id,document_id,workspace_id,status,completed_at) select $1,id,workspace_id,'completed',extracted_at from documents where id=$2",[randomUUID(),optedUpload]);
  const leased=await leaseDispatch(optedUpload);
  assert.equal(leased.status,'ready');
  assert.equal(leased.documentId,optedUpload);
  assert.equal(await leaseDispatch(optedUpload),null,'active lease prevents duplicate publication');
  await db.query("update statement_semantic_dispatch set lease_until=now()-interval '1 second' where document_id=$1",[optedUpload]);
  const recovered=await leaseDispatch(optedUpload);
  assert.equal(recovered.status,'ready');assert.notEqual(recovered.dispatchId,leased.dispatchId);
  assert.equal(await startDispatch(optedUpload,leased.dispatchId),false,'expired publication is fenced');
  assert.equal(await startDispatch(optedUpload,recovered.dispatchId),true);
  assert.equal(await startDispatch(optedUpload,recovered.dispatchId),false,'duplicate delivery cannot acquire the running lease');
  assert.equal(await finishDispatch(optedUpload,leased.dispatchId,'complete'),false);
  assert.equal(await finishDispatch(optedUpload,recovered.dispatchId,'continue'),true);
  assert.equal((await dispatchState(optedUpload)).state,'pending');
  const next=await leaseDispatch(optedUpload);
  assert.equal(await startDispatch(optedUpload,next.dispatchId),true);
  await db.query("insert into statement_semantic_ai_attempts(document_id,source_sha256,statement_sequence,batch_id) values($1,$2,1,$3)",[optedUpload,source,randomUUID()]);
  await db.query("update statement_semantic_dispatch set lease_until=now()-interval '1 second' where document_id=$1",[optedUpload]);
  assert.deepEqual(await leaseDispatch(optedUpload),{status:'interrupted'},'uncertain inference is not automatically replayed');
  assert.equal(await leaseDispatch(optedUpload),null);
  assert.equal((await dispatchState(optedUpload)).state,'interrupted');
  assert.equal(await finishDispatch(optedUpload,next.dispatchId,'complete'),false,'stale worker cannot clear an interruption');
  for(const role of ['anon','authenticated','service_role']){
    for(const sig of ['lease_statement_semantic_dispatch(uuid)','start_statement_semantic_dispatch(uuid,uuid)','finish_statement_semantic_dispatch(uuid,uuid,text)'])
      assert.equal((await db.query('select has_function_privilege($1,$2,$3) allowed',[role,'public.'+sig,'execute'])).rows[0].allowed,role==='service_role');
    assert.equal((await db.query("select has_table_privilege($1,'public.statement_semantic_dispatch','select') allowed",[role])).rows[0].allowed,role==='service_role');
  }
  console.log('PASS optional upload acknowledgment, durable dispatch, expired publication recovery, stale delivery fencing, uncertain inference pause, and service-only permissions');
  const claimSemantic='select public.claim_statement_semantic_batch($1,$2) result';
  const saveSemantic='select public.save_statement_semantic_batch($1,$2,$3,$4,$5::jsonb) saved';
  for(const role of ['anon','authenticated','service_role']){
    for(const name of ['claim_statement_semantic_batch(uuid,uuid)','save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb)']){
      assert.equal((await db.query('select has_function_privilege($1,$2,$3) allowed',[role,'public.'+name,'execute'])).rows[0].allowed,role==='service_role');
    }
    assert.equal((await db.query("select has_table_privilege($1,'public.statement_semantic_ai_attempts','select') allowed",[role])).rows[0].allowed,role==='service_role');
  }
  const tokens=new Map();
  const activate=async doc=>{
    await db.exec('reset role');
    await db.query("update documents d set uploaded_by=w.owner_id from workspaces w where d.id=$1 and w.id=d.workspace_id",[doc]);
    await db.query("insert into document_processing_consents select id,uploaded_by,version from documents cross join (values ('2026-11-22-groq-vision-6'),('2026-11-25-unified-semantic-1')) v(version) where id=$1 on conflict do nothing",[doc]);
    await db.query("insert into statement_semantic_dispatch(document_id) values($1) on conflict do nothing",[doc]);
    const lease=await leaseDispatch(doc);assert.equal(lease.status,'ready');assert.equal(await startDispatch(doc,lease.dispatchId),true);
    tokens.set(doc,lease.dispatchId);return lease.dispatchId;
  };
  const claimBatch=async doc=>{
    if(!tokens.has(doc))await activate(doc);
    await db.exec('reset role;set role service_role');
    const result=(await db.query(claimSemantic,[doc,tokens.get(doc)])).rows[0].result;
    await db.exec('reset role');return result;
  };
  const saveBatch=async(doc,batch,proposals,hash=source)=>{
    await db.exec('reset role;set role service_role');
    const result=(await db.query(saveSemantic,[doc,tokens.get(doc),hash,batch,JSON.stringify(proposals)])).rows[0].saved;
    await db.exec('reset role');return result;
  };
  const proposal={sequence:1,category:'Interest Income',title:'Monthly deposit interest',evidence:'Savings interest credited',kind:'bank_event',is_p2p:false,confidence:0.95};
  const e=await make(personal);
  const eBatch=await claimBatch(e.doc);
  assert.equal(eBatch.rows.length,1);
  assert.equal(await claimBatch(e.doc),null);
  assert.equal(await saveBatch(e.doc,eBatch.batch_id,[proposal],'b'.repeat(64)),0);
  assert.equal(await saveBatch(e.doc,randomUUID(),[proposal]),0);
  assert.equal(await saveBatch(e.doc,eBatch.batch_id,[proposal]),1);
  assert.equal(await saveBatch(e.doc,eBatch.batch_id,[proposal]),0);
  await flags(e.tx,false,false,false);
  assert.equal((await state(e.tx)).amount,'1.0001');
  assert.equal((await state(e.tx)).description,'Savings interest credited');
  assert.equal((await db.query('select transaction_label from transactions where id=$1',[e.tx])).rows[0].transaction_label,'Monthly deposit interest');
  const g=await make(ca);
  const gBatch=await claimBatch(g.doc);
  assert.equal(await saveBatch(g.doc,gBatch.batch_id,[proposal]),1);
  await flags(g.tx,true,true,true);
  const h=await make(personal);
  const hBatch=await claimBatch(h.doc);
  await db.query("update transactions set manual_description='My manual title' where id=$1",[h.tx]);
  assert.equal(await saveBatch(h.doc,hBatch.batch_id,[proposal]),0);
  assert.equal((await db.query('select manual_description from transactions where id=$1',[h.tx])).rows[0].manual_description,'My manual title');
  const i=await make(personal);
  const iBatch=await claimBatch(i.doc);
  assert.equal(await saveBatch(i.doc,iBatch.batch_id,[{...proposal,evidence:'invented merchant'}]),0);
  await flags(i.tx,true,true,false);
  const k=await make(personal);
  const kBatch=await claimBatch(k.doc);
  assert.equal(await saveBatch(k.doc,kBatch.batch_id,[{...proposal,is_p2p:true,title:'Transfer received'}]),1);
  await flags(k.tx,true,true,false);
  assert.equal((await state(k.tx)).category_source,null);
  const m=await make(personal);
  await activate(m.doc);
  await db.query("update documents set locked=true where id=$1",[m.doc]);
  await db.exec('set role service_role');
  await assert.rejects(db.query(claimSemantic,[m.doc,tokens.get(m.doc)]),/document_locked/);
  await db.exec('reset role');
  {
  // All rows participate in the match, including a counterpart beyond the
  // first 20-row batch. Exact decimal equality is not JS floating point.
  const a=await make(personal);
  await db.query("update transactions set description='CRA/123456789012/ADJ',merchant_raw='CRA/123456789012/ADJ',amount=-9007199254740991.1234,currency='INR',direction='debit' where id=$1",[a.tx]);
  await db.query("insert into transactions(document_id,workspace_id,statement_sequence,description,merchant_raw,amount,currency,direction) values($1,$2,25,'UPI/123456789012/SHOP','UPI/123456789012/SHOP',9007199254740991.1234,'INR','credit')",[a.doc,personal]);
  // Sequence 25 is outside first claim due to twenty intervening eligible rows.
  await db.query("insert into transactions(document_id,workspace_id,statement_sequence,description,amount,currency,direction) select $1,$2,n,'Synthetic merchant',-1,'INR','debit' from generate_series(2,21) n",[a.doc,personal]);
  const ab=await claimBatch(a.doc);
  assert.equal(ab.rows.length,20);assert.equal(ab.rows[0].possible_adjustment,true);
  assert.equal(ab.rows.some(row=>row.statement_sequence===25),false);
  assert.equal((await db.query("select related_statement_sequence from statement_semantic_ai_attempts where document_id=$1 and statement_sequence=1",[a.doc])).rows[0].related_statement_sequence,25);
  assert.equal(await saveBatch(a.doc,ab.batch_id,[{...proposal,evidence:'CRA',title:'Invented merchant',category:'Interest Income'}]),1);
  const adjustment=(await db.query('select transaction_label,amount::text amount,description,category_id from transactions where id=$1',[a.tx])).rows[0];
  assert.deepEqual(adjustment,{transaction_label:'Possible bank adjustment',amount:'-9007199254740991.1234',description:'CRA/123456789012/ADJ',category_id:null});
  for(const [suffix,amount,currency,direction,duplicate] of [['amount','9007199254740991.1235','INR','credit',false],['currency','9007199254740991.1234','USD','credit',false],['direction','9007199254740991.1234','INR','debit',false],['duplicate','9007199254740991.1234','INR','credit',true]]){
    const x=await make(personal);
    await db.query("update transactions set merchant_raw='CRA/123456789012/ADJ',amount=-9007199254740991.1234,currency='INR',direction='debit' where id=$1",[x.tx]);
    await db.query("insert into transactions(document_id,workspace_id,statement_sequence,merchant_raw,amount,currency,direction) values($1,$2,2,'UPI/123456789012/SHOP',$3,$4,$5)",[x.doc,personal,amount,currency,direction]);
    if(duplicate)await db.query("insert into transactions(document_id,workspace_id,statement_sequence,merchant_raw,amount,currency,direction) values($1,$2,3,'UPI/123456789012/SHOP',$3,$4,$5)",[x.doc,personal,amount,currency,direction]);
    assert.equal((await claimBatch(x.doc)).rows[0].possible_adjustment,false,suffix);
  }
  // Explicit recovery preserves attempts, rejects stale resumes and outsiders,
  // and fences an old delivery from claiming or saving new work.
  const r=await make(ca);const rBatch=await claimBatch(r.doc);const oldToken=tokens.get(r.doc);
  await db.query("insert into transactions(document_id,workspace_id,statement_sequence,description,amount,currency,direction) values($1,$2,2,'New synthetic row',1,'INR','credit')",[r.doc,ca]);
  assert.equal(await finishDispatch(r.doc,oldToken,'interrupted'),true);
  const statusSql='select public.get_statement_semantic_status($1) result';
  const resumeSql='select public.resume_statement_semantic_dispatch($1,$2) result';
  await asUser(outsider);
  assert.equal((await db.query(statusSql,[r.doc])).rows[0].result,null);
  assert.equal((await db.query(resumeSql,[r.doc,new Date().toISOString()])).rows[0].result,false);
  await asUser(caOwner);
  const status=(await db.query(statusSql,[r.doc])).rows[0].result;
  assert.equal(status.state,'interrupted');assert.equal(status.uncertain,1);
  assert.equal((await db.query(resumeSql,[r.doc,'2026-01-01T00:00:00Z'])).rows[0].result,false);
  assert.equal((await db.query(resumeSql,[r.doc,status.version])).rows[0].result,true);
  assert.equal((await db.query(resumeSql,[r.doc,status.version])).rows[0].result,false);
  assert.equal((await db.query(statusSql,[r.doc])).rows[0].result.skipped,1);
  await db.exec('reset role');
  const fresh=await leaseDispatch(r.doc);assert.equal(await startDispatch(r.doc,fresh.dispatchId),true);
  tokens.set(r.doc,fresh.dispatchId);
  await db.exec('set role service_role');
  await assert.rejects(db.query(claimSemantic,[r.doc,oldToken]),/semantic_dispatch_or_consent_invalid/);
  await assert.rejects(db.query(saveSemantic,[r.doc,oldToken,source,rBatch.batch_id,JSON.stringify([proposal])]),/semantic_dispatch_or_consent_invalid/);
  await db.exec('reset role');
  const later=await claimBatch(r.doc);assert.deepEqual(later.rows.map(row=>row.statement_sequence),[2]);
  await db.query("delete from document_processing_consents where document_id=$1 and notice_version='2026-11-25-unified-semantic-1'",[r.doc]);
  await db.exec('set role service_role');
  await assert.rejects(db.query(saveSemantic,[r.doc,fresh.dispatchId,source,later.batch_id,JSON.stringify([proposal])]),/semantic_dispatch_or_consent_invalid/);
  await db.exec('reset role');
  assert.equal((await state(r.tx)).category_source,null);
  for(const name of ['get_statement_semantic_status(uuid)','resume_statement_semantic_dispatch(uuid,timestamptz)']){
    assert.equal((await db.query("select has_function_privilege('anon',$1,'execute') allowed",['public.'+name])).rows[0].allowed,false);
    assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') allowed",['public.'+name])).rows[0].allowed,true);
  }
  const completed=await make(personal);const completedBatch=await claimBatch(completed.doc);
  assert.equal(await saveBatch(completed.doc,completedBatch.batch_id,[proposal]),1);
  assert.equal(await finishDispatch(completed.doc,tokens.get(completed.doc),'complete'),true);
  assert.equal((await dispatchState(completed.doc)).state,'done');
  await db.query("insert into transactions(document_id,workspace_id,statement_sequence,description,amount,currency,direction) values($1,$2,2,'Newly confirmed source row',1,'INR','credit')",[completed.doc,personal]);
  assert.equal((await dispatchState(completed.doc)).state,'pending');
  const resumed=await leaseDispatch(completed.doc);assert.equal(await startDispatch(completed.doc,resumed.dispatchId),true);
  tokens.set(completed.doc,resumed.dispatchId);
  assert.deepEqual((await claimBatch(completed.doc)).rows.map(row=>row.statement_sequence),[2]);
  console.log('PASS cross-batch adjustment matching, exact precision and ambiguity rejection, authenticated recovery, idempotency, stale dispatch fencing and consent at save boundary');
  }

  // Account-wide signup and settings preference uses actual new SQL, after
  // all original per-document consent and worker tests above.
  await db.exec('reset role');
  const accountNotice='2026-11-26-account-semantic-1',docNotice='2026-11-25-unified-semantic-1',baseNotice='2026-11-22-groq-vision-6';
  await db.exec(readFileSync(findMigration('_account_semantic_enrichment_preference.sql'),'utf8'));
  await db.query("insert into auth.users values($1,'{}'),($2,'{}'),($3,'{}')",[owner,caOwner,outsider]);
  const signupUser=randomUUID(),declineUser=randomUUID(),wrongVersion=randomUUID();
  const seedMeta={terms_accepted:true,adult_confirmed:true,semantic_enrichment_opt_in:true,semantic_account_notice_version:accountNotice};
  await db.query('insert into auth.users values($1,$2::jsonb),($3,$4::jsonb),($5,$6::jsonb)',[signupUser,JSON.stringify(seedMeta),declineUser,JSON.stringify({...seedMeta,semantic_enrichment_opt_in:false}),wrongVersion,JSON.stringify({...seedMeta,semantic_account_notice_version:'old'})]);
  assert.equal((await db.query('select user_id from account_semantic_preferences')).rows.length,1);
  assert.equal((await db.query('select enabled from account_semantic_preferences where user_id=$1',[signupUser])).rows[0].enabled,true);
  await db.query('update auth.users set raw_user_meta_data=$2::jsonb where id=$1',[declineUser,JSON.stringify(seedMeta)]);
  assert.equal((await db.query('select count(*)::int n from account_semantic_preferences where user_id=$1',[declineUser])).rows[0].n,0,'later metadata edits may not enable processing');
  const setPref='select public.set_account_semantic_preference($1,$2) result';
  const prep="select public.prepare_account_consented_statement_upload($1,$2,'synthetic.pdf','application/pdf',100::bigint,$3,$4,null,null,$5) result";
  const consentValid=async id=>(await db.query('select public.statement_semantic_consent_valid($1) result',[id])).rows[0].result;
  const scopedDoc=async id=>(await db.query('select count(*)::int n from document_processing_consents where document_id=$1 and notice_version=$2 and semantic_revoked_at is null',[id,docNotice])).rows[0].n;
  for(const [workspace,user] of [[personal,owner],[ca,caOwner]]){
    const defaultDoc=randomUUID(),newDoc=randomUUID(),disabledDoc=randomUUID(),newAfterWithdrawal=randomUUID();
    await asUser(user);
    await db.query(prep,[defaultDoc,workspace,source,baseNotice,true]);
    const retiredDoc=randomUUID();await db.query(uploadConsent,[retiredDoc,workspace,source,docNotice]);
    await db.exec('reset role');assert.equal(await scopedDoc(retiredDoc),0,'cached old upload form cannot grant expanded consent');await asUser(user);
    await assert.rejects(db.query(setPref,[true,'old']),/semantic_notice_required/);
    await db.query(setPref,[true,accountNotice]);
    await db.query(prep,[defaultDoc,workspace,source,baseNotice,true]); // resume must not opt in
    await db.query(prep,[newDoc,workspace,source,baseNotice,true]);
    await db.query(prep,[disabledDoc,workspace,source,baseNotice,false]);
    await db.exec('reset role');
    assert.equal(await scopedDoc(defaultDoc),0);assert.equal(await scopedDoc(disabledDoc),0);
    assert.equal(await scopedDoc(newDoc),1);assert.equal(await consentValid(newDoc),true);
    await asUser(user);
    assert.equal((await db.query('select count(*)::int n from account_semantic_preferences')).rows[0].n,1,'RLS only reveals own preference');
    await assert.rejects(db.query('update account_semantic_preferences set enabled=false'),/permission denied/);
    await db.query(setPref,[false,accountNotice]);
    await db.exec('reset role');
    assert.equal(await consentValid(newDoc),false);
    assert.equal((await db.query('select count(*)::int n from document_processing_consents where document_id=$1 and notice_version=$2 and semantic_revoked_at is not null',[newDoc,docNotice])).rows[0].n,1,'withdrawal preserves evidence');
    await asUser(user);
    await db.query(setPref,[true,accountNotice]);
    await db.query(prep,[newDoc,workspace,source,baseNotice,true]);
    await db.query(prep,[newAfterWithdrawal,workspace,source,baseNotice,true]);
    await db.exec('reset role');
    assert.equal(await consentValid(newDoc),false,'re-enable does not restore old consent');
    assert.equal(await consentValid(newAfterWithdrawal),true);
  }
  for(const name of ['set_account_semantic_preference(boolean,text)','prepare_account_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid,boolean)']){
    assert.equal((await db.query("select has_function_privilege('anon',$1,'execute') allowed",['public.'+name])).rows[0].allowed,false);
    assert.equal((await db.query("select has_function_privilege('authenticated',$1,'execute') allowed",['public.'+name])).rows[0].allowed,true);
  }
  const withdrawal=await make(personal);
  const pending=await claimBatch(withdrawal.doc);
  await asUser(owner);
  await db.query(setPref,[false,accountNotice]);
  await db.exec('reset role;set role service_role');
  await assert.rejects(db.query(saveSemantic,[withdrawal.doc,tokens.get(withdrawal.doc),source,pending.batch_id,JSON.stringify([proposal])]),/semantic_dispatch_or_consent_invalid/);
  await db.exec('reset role');

  // Apply compact classifier/cache migration against the real preceding functions.
  await db.exec(`create table ca_clients(id uuid primary key,workspace_id uuid references workspaces(id),status text);create table client_documents(document_id uuid references documents(id),client_id uuid references ca_clients(id),primary key(document_id,client_id));grant select on ca_clients,client_documents to service_role;`);
  await db.exec(readFileSync(findMigration('_semantic_compact_classifier_cache.sql'),'utf8'));
  await db.exec(readFileSync(findMigration('_ai_contextual_summary_and_enrichment.sql'),'utf8'));
  const summaryFixture=await make(personal,{opening_balance:'0.0000',closing_balance:'999.1234',opening_balance_source:'statement_summary_model',closing_balance_source:'statement_summary_model',opening_balance_check:'unverifiable',closing_balance_check:'unverifiable',statement_order:'desc'});
  const summaryEvidence=(await db.query('select statement_metadata from documents where id=$1',[summaryFixture.doc])).rows[0].statement_metadata;
  assert.equal(summaryEvidence.opening_balance,'0.0000');assert.equal(summaryEvidence.closing_balance,'999.1234');assert.equal(summaryEvidence.statement_order,'desc');assert.equal(summaryEvidence.opening_balance_source,'statement_summary_model');
  const seedScope=async(w,u,client=null)=>{
    await asUser(u);await db.query(setPref,[true,accountNotice]);
    const id=randomUUID();await db.query(prep,[id,w,source,baseNotice,true]);await db.exec('reset role');
    await db.query("update documents set status='completed' where id=$1",[id]);
    if(client)await db.query('insert into client_documents values($1,$2)',[id,client]);
    return id;
  };
  const personalOne=await seedScope(personal,owner),personalTwo=await seedScope(personal,owner);
  const clientA=randomUUID(),clientB=randomUUID();
  await db.query("insert into ca_clients values($1,$3,'active'),($2,$3,'active')",[clientA,clientB,ca]);
  const caOne=await seedScope(ca,caOwner,clientA),caTwo=await seedScope(ca,caOwner,clientA),caOther=await seedScope(ca,caOwner,clientB),caNone=await seedScope(ca,caOwner);
  const sig='c'.repeat(64),sealed='synthetic-encrypted-opaque-result-'.repeat(3);
  const cacheWrite='select public.write_statement_semantic_cache($1,$2::jsonb) n';
  const entries=JSON.stringify([{signature_hash:sig,sealed_result:sealed}]);
  const cacheRead='select * from public.read_statement_semantic_cache($1,$2::text[])';
  await db.exec('set role service_role');
  assert.equal((await db.query(cacheWrite,[personalOne,entries])).rows[0].n,1);
  assert.equal((await db.query(cacheRead,[personalTwo,[sig]])).rows.length,1);
  assert.equal((await db.query(cacheRead,[caOne,[sig]])).rows.length,0);
  assert.equal((await db.query(cacheWrite,[caOne,entries])).rows[0].n,1);
  assert.equal((await db.query(cacheRead,[caTwo,[sig]])).rows.length,1);
  assert.equal((await db.query(cacheRead,[caOther,[sig]])).rows.length,0);
  assert.equal((await db.query(cacheWrite,[caNone,entries])).rows[0].n,0);
  await db.exec('reset role');
  await db.query("update semantic_signature_cache set expires_at=now()-interval '1 minute' where user_id=$1",[caOwner]);
  await db.exec('set role service_role');
  assert.equal((await db.query(cacheRead,[caTwo,[sig]])).rows.length,0);
  assert.equal((await db.query('select public.prune_statement_semantic_cache() n')).rows[0].n,1);
  await asUser(owner);
  await assert.rejects(db.query(cacheRead,[personalTwo,[sig]]),/permission denied/);
  await db.query(setPref,[false,accountNotice]);
  await db.exec('reset role;set role service_role');
  assert.equal((await db.query(cacheRead,[personalTwo,[sig]])).rows.length,0);
  assert.equal((await db.query(cacheWrite,[personalTwo,entries])).rows[0].n,0);
  await db.exec('reset role');
  assert.equal((await db.query('select count(*)::int n from semantic_signature_cache')).rows[0].n,0);
  // Model identity is recorded separately from extraction provenance.
  await asUser(owner);await db.query(setPref,[true,accountNotice]);await db.exec('reset role');
  const modelFixture=await make(personal);const modelClaim=await claimBatch(modelFixture.doc);
  await db.exec('set role service_role');
  const modelSave=await db.query(saveSemantic,[modelFixture.doc,tokens.get(modelFixture.doc),source,modelClaim.batch_id,JSON.stringify([{...proposal,model:'@cf/zai-org/glm-4.7-flash'}])]);
  await db.exec('reset role');
  assert.ok(modelSave.rows[0].saved>0);
  assert.ok((await db.query("select semantic_model from transactions where document_id=$1 and semantic_model='@cf/zai-org/glm-4.7-flash'",[modelFixture.doc])).rows.length>0);
  const contextualFixture=await make(personal);
  const token=await activate(contextualFixture.doc);
  await db.query(`insert into transactions(document_id,workspace_id,transaction_date,statement_sequence,description,merchant_raw,amount,currency,direction,category_review_required,review_required) select $1,$2,'2026-11-01',n,'Synthetic merchant','Synthetic merchant',1.0001,'INR','debit',true,true from generate_series(2,65)n`,[contextualFixture.doc,personal]);
  for(const role of ['anon','authenticated','service_role']){
    assert.equal((await db.query("select has_function_privilege($1,'public.claim_statement_semantic_context_batch(uuid,uuid)','execute') allowed",[role])).rows[0].allowed,role==='service_role');
  }
  const contextClaim='select public.claim_statement_semantic_context_batch($1,$2) result';
  await db.exec('set role service_role');
  const first=(await db.query(contextClaim,[contextualFixture.doc,token])).rows[0].result;
  assert.equal(first.rows.length,60);
  assert.deepEqual(first.rows.map(r=>r.statement_sequence),Array.from({length:60},(_,i)=>i+1));
  assert.ok(first.rows.every(r=>!r.possible_adjustment));
  assert.ok(first.rows.every(r=>!('amount' in r)&&!('date' in r)));
  const contextualModel='@cf/google/gemma-4-26b-a4b-it';
  const proposals=first.rows.slice(1).map(r=>({sequence:r.statement_sequence,category:null,title:'7-Eleven Shop',counterparty:'Seven Eleven',evidence:'Synthetic merchant',kind:'unknown',is_p2p:false,confidence:.95,model:contextualModel}));
  assert.equal((await db.query(saveSemantic,[contextualFixture.doc,token,source,first.batch_id,JSON.stringify(proposals)])).rows[0].saved,59);
  const second=(await db.query(contextClaim,[contextualFixture.doc,token])).rows[0].result;
  assert.equal(second.rows.length,5);
  await db.exec('reset role');
  assert.equal((await db.query("select count(*)::int n from transactions where document_id=$1 and transaction_label='7-Eleven Shop' and semantic_counterparty='Seven Eleven' and amount=1.0001",[contextualFixture.doc])).rows[0].n,59);
  // The authenticated Personal list uses a projected RPC rather than a direct SELECT.
  await db.exec('alter table public.workspaces add column if not exists created_at timestamptz default now();grant select on workspaces to authenticated;');
  await asUser(owner);
  const personalList=(await db.query("select public.search_personal_transactions(1,100,'Seven Eleven') result")).rows[0].result;
  assert.equal(personalList.count,59);
  assert.ok(personalList.rows.every(r=>r.semantic_model===contextualModel&&r.semantic_counterparty==='Seven Eleven'));
  await asUser(outsider);
  assert.equal((await db.query("select public.search_personal_transactions(1,100,'Seven Eleven') result")).rows[0].result.count,0);
  await db.exec('reset role');
  console.log('PASS 60-row contextual claims, no arithmetic linking, no raw monetary fields in claim payload, model title persistence and exact amounts');
  const qaEnv={BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32),BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'synthetic-only'};
  const realFetch=globalThis.fetch;
  const qaStatus='select public.get_statement_semantic_status($1) result';
  for(const [workspace,user,other] of [[personal,owner,caOwner],[ca,caOwner,owner]]){
    for(const [model,captureName,testFallback] of [[DESCRIPTION_PRIMARY_MODEL,'gemma-core',false],[DESCRIPTION_FALLBACK_MODEL,'glm-edge',true]]){
      await asUser(user);await db.query(setPref,[true,accountNotice]);await db.exec('reset role');
      const row=await make(workspace);const token=await activate(row.doc);
      const response=JSON.parse(readFileSync('tests/fixtures/semantic-benchmark/'+captureName+'.json','utf8'));
      const tuple=JSON.parse(response.result.choices[0].message.content).r.find(t=>t[1]===21);
      assert.ok(tuple);response.result.choices[0].message.content=JSON.stringify({r:[[0,...tuple.slice(1)]]});
      let requests=0,fallback=0;
      globalThis.fetch=async(url,options)=>{
        requests++;assert.equal(JSON.parse(JSON.parse(options.body).messages[1].content).length,1);
        if(testFallback&&requests<=2){assert.ok(url.endsWith('/'+DESCRIPTION_PRIMARY_MODEL));return new Response(null,{status:429});}
        assert.ok(url.endsWith('/'+model));
        if(testFallback)fallback++;
        return Response.json(response);
      };
      try{
        const outcome=await runSemanticBatches({signal:AbortSignal.timeout(20000),maxBatches:2,consent:()=>consentValid(row.doc),
          claim:()=>claimBatch(row.doc),classify:rows=>createStatementWorkersAi(qaEnv).classifyTransactions(rows,undefined,{authorize:()=>consentValid(row.doc),sleep:async()=>{}}),
          save:(payload,proposals)=>saveBatch(row.doc,payload.batch_id,proposals)});
        assert.equal(outcome,'complete');assert.equal(requests,testFallback?3:1);
        assert.equal(fallback,testFallback?1:0);assert.equal(await finishDispatch(row.doc,token,'complete'),true);
        const persisted=(await db.query("select t.semantic_model,t.transaction_label,t.amount::text amount,t.description,c.name category from transactions t join categories c on c.id=t.category_id where t.id=$1",[row.tx])).rows[0];
        assert.ok([model,'@cf/qwen/qwen3.8-27b'].includes(persisted.semantic_model));assert.equal(persisted.category,'Interest Income');assert.ok(persisted.transaction_label);
        assert.equal(persisted.amount,'1.0001');assert.equal(persisted.description,'Savings interest credited');
        await flags(row.tx,...(workspace===ca?[true,true,true]:[false,false,false]));
        await asUser(user);const summary=(await db.query(qaStatus,[row.doc])).rows[0].result;assert.ok(summary);assert.equal(summary.state,'done');
        await asUser(other);assert.equal((await db.query(qaStatus,[row.doc])).rows[0].result,null);await db.exec('reset role');
        console.log('PASS capture-to-persistence and authenticated scope',workspace===ca?'CA':'Personal',model);
      }finally{globalThis.fetch=realFetch;await db.exec('reset role');}
    }
  }
  console.log('PASS compact cache: same authorized scope, tenant/client isolation, expiry, withdrawal, no anonymous or authenticated cache access, distinct model provenance');

  console.log('PASS signup account opt-in, default off, both workspace upload scopes, disabled feature, no retroactive opt-in, preference RLS, withdrawal and re-enable fencing');
  console.log('PASS unified semantic batch claims and persistence: source and batch fencing, replay prevention, personal and CA review flags, manual edit preservation, exact money, lock and role checks');
  console.log('PASS real review and category RPCs with checkpoint finalizer and shared writer fixture: personal, CA, independent flags, legacy, exact amounts and authorization');
}finally{await db.close();}
