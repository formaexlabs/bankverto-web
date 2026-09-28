import fs from 'node:fs';
export async function run(db,assert,{user,ws,ca,cl,other}){
 const policies=JSON.parse(fs.readFileSync(new URL('./fixtures/policies.json',import.meta.url),'utf8'));
 for(const p of policies.filter(p=>['documents','ca_rules','ca_ledger_mappings','ca_reconciliation_items'].includes(p.tablename))){
  if(p.policyname==='documents_insert_scoped')continue;
  await db.exec(`alter table public.${p.tablename} enable row level security;create policy "${p.policyname}" on public.${p.tablename} for ${p.cmd} to authenticated ${p.qual?'using ('+p.qual+')':''} ${p.with_check?'with check ('+p.with_check+')':''}`);
 }
 await db.exec(`grant insert,update,delete on ca_document_requests,ca_rules,ca_ledger_mappings,ca_reconciliation_items to authenticated;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;alter table storage.objects enable row level security;update billing_plans set client_limit=2 where code='ca_free';
 insert into workspace_members(workspace_id,user_id,client_id,role) values('${ca}','${other}','${cl}','user');`);
 const directory=(await db.query('select * from get_ca_team_directory($1)',[ca])).rows;
 assert(directory.some(row=>row.user_id===other&&row.email==='client@example.com'),'CA manager team directory returns member email without exposing auth users directly');
 const second=(await db.query("insert into ca_clients(workspace_id,status) values($1,'active') returning id",[ca])).rows[0].id;
 const caPlan=(await db.query("select id from billing_plans where code='ca_free'")).rows[0].id;
 await db.query("insert into subscriptions(user_id,workspace_id,plan_id,billing_interval,status,current_period_end) values($1,$2,$3,'monthly','active',now()+interval '30 days')",[user,ca,caPlan]);
 await db.query("insert into payg_credit_ledger(user_id,workspace_id,pages_delta,reason) values($1,$2,10,'test_credit')",[user,ca]);
 await db.query("insert into workspace_invites(workspace_id,email,role,token_hash,expires_at) values($1,'pending@example.com','user','test-hash',now()+interval '1 day')",[ca]);
 await db.query("insert into audit_logs(workspace_id,actor_id,action) values($1,$2,'manager_test')",[ca,user]);
 const docIds=[];
 for(const [clientId,owner] of [[cl,other],[second,user]]){
  const id=(await db.query("insert into documents(workspace_id,uploaded_by,status,original_filename,byte_size) values($1,$2,'uploaded','test.csv',123) returning id",[ca,owner])).rows[0].id;
  docIds.push(id);
  await db.query('update documents set storage_path=$1 where id=$2',[`${ca}/${id}/test.csv`,id]);
  await db.query('insert into client_documents(document_id,client_id) values($1,$2)',[id,clientId]);
  await db.query("insert into transactions(document_id,workspace_id,transaction_date,amount,currency,direction) values($1,$2,'2026-01-01',12.34,'GBP','debit')",[id,ca]);
  await db.query("insert into ca_document_requests(workspace_id,client_id,title,status,requested_by) values($1,$2,'Statement','open',$3)",[ca,clientId,user]);
  await db.query("insert into storage.objects(bucket_id,name) values('bank-statements',$1)",[`${ca}/${id}/test.csv`]);
 }
 await db.exec(`select set_config('request.jwt.claim.sub','${other}',false);select set_config('request.jwt.claim.role','authenticated',false);set role authenticated;`);
 assert((await db.query('select id from documents')).rows.map(r=>r.id).join()===docIds[0],'CA client sees only its assigned document, even in the same practice');
 assert((await db.query('select id from transactions')).rows.length===1,'CA client cannot read another client transaction');
 try{await db.query('select * from get_ca_workspace_usage($1)',[ca]);throw Error('client billing usage accepted')}catch(e){assert(e.message.includes('workspace_manager_required'),'CA client cannot bypass manager-only billing usage RPC')}
 assert((await db.query('select * from subscriptions where workspace_id=$1',[ca])).rows.length===0,'CA client cannot read practice subscription metadata directly');
 assert((await db.query('select * from payg_credit_ledger where workspace_id=$1',[ca])).rows.length===0,'CA client cannot read practice PAYG ledger directly');
 assert((await db.query('select * from workspace_invites where workspace_id=$1',[ca])).rows.length===0,'CA client cannot enumerate practice invitation emails');
 assert((await db.query('select * from audit_logs where workspace_id=$1',[ca])).rows.length===0,'CA client cannot read practice audit history');
 const visibleMembers=(await db.query('select user_id from workspace_members where workspace_id=$1 order by user_id',[ca])).rows;
 assert(visibleMembers.length===1&&visibleMembers[0].user_id===other,'CA client can read only its own membership row');
 assert((await db.query('select * from export_transaction_snapshot($1,$2)',[ca,'csv_export'])).rows[0].export_transaction_snapshot.length===1,'CA export snapshot preserves client-level RLS');
 assert((await db.query('select * from export_transaction_snapshot($1,$2,null,null,$3)',[ca,'csv_export',second])).rows[0].export_transaction_snapshot.length===0,'crafted sibling-client export returns no records');
 try{await db.query("select prepare_transaction_export($1,'csv',null,null,$2)",[ca,second]);throw Error('sibling async export accepted')}catch(e){assert(e.message.includes('client_access_denied'),'crafted sibling-client asynchronous export is rejected')}
 const exportId=(await db.query("select prepare_transaction_export($1,'csv') id",[ca])).rows[0].id;
 try{await db.query('select * from export_snapshot_rows where export_id=$1',[exportId]);throw Error('private snapshot readable')}catch(e){assert(e.message.includes('permission denied'),'large-export snapshots are not readable by clients')}
 assert((await db.query('select * from storage.objects')).rows.length===1,'storage reads honor exact authorized document path');
 try{await db.query("insert into storage.objects(bucket_id,name) values('bank-statements',$1)",[`${ca}/${docIds[0]}/different.csv`]);throw Error('unexpected access')}catch(e){assert(e.message.includes('row-level security'),'alternate object name cannot bypass storage authorization')}
 const request=(await db.query('select id from ca_document_requests')).rows[0];
 try{await db.query("update ca_document_requests set status='submitted',title='Rewritten' where id=$1",[request.id]);throw Error('unexpected write')}catch(e){assert(e.message.includes('invalid_client_request_update'),'client submission cannot overwrite request content')}
 await db.query("update ca_document_requests set status='submitted' where id=$1",[request.id]);
 assert((await db.query('select status from ca_document_requests where id=$1',[request.id])).rows[0].status==='submitted','client can submit its own open request');
 try{await db.query("insert into ca_rules(workspace_id,name,pattern,merchant_name) values($1,'Unauthorized','shop','Shop')",[ca]);throw Error('unexpected write')}catch(e){assert(e.message.includes('row-level security'),'portal member cannot create practice-wide rules')}
 await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user}',false);select set_config('request.jwt.claim.role','authenticated',false);set role authenticated;`);
 assert((await db.query('select * from subscriptions where workspace_id=$1',[ca])).rows.length===1,'CA manager can read workspace subscription metadata');
 assert((await db.query("select * from payg_credit_ledger where workspace_id=$1 and reason='test_credit'",[ca])).rows.length===1,'CA manager can read workspace PAYG ledger');
 assert((await db.query('select * from workspace_invites where workspace_id=$1',[ca])).rows.length===1,'CA manager can read workspace invitations');
 assert((await db.query('select * from audit_logs where workspace_id=$1',[ca])).rows.length>=1,'CA manager can read workspace audit history');
 try{await db.query("insert into audit_logs(workspace_id,actor_id,action) values($1,$2,'forged')",[ca,user]);throw Error('audit insert accepted')}catch(e){assert(e.message.includes('permission denied'),'authenticated manager cannot forge audit rows directly')}
 try{await db.query("insert into workspace_invites(workspace_id,email,role,token_hash,expires_at) values($1,'direct@example.com','user','direct',now()+interval '1 day')",[ca]);throw Error('direct invite insert accepted')}catch(e){assert(e.message.includes('permission denied'),'CA manager cannot bypass the server invitation route')}
 try{await db.query("insert into payg_credit_ledger(user_id,workspace_id,pages_delta,reason) values($1,$2,999,'forged')",[user,ca]);throw Error('direct ledger insert accepted')}catch(e){assert(e.message.includes('permission denied'),'CA manager cannot forge PAYG credits directly')}
 try{await db.query('delete from workspace_members where workspace_id=$1 and user_id=$2',[ca,other]);throw Error('direct member delete accepted')}catch(e){assert(e.message.includes('permission denied'),'CA manager cannot bypass the scoped member-removal RPC')}
 await db.query('update workspace_members set client_id=$1 where workspace_id=$2 and user_id=$3',[second,ca,other]);
 assert((await db.query('select client_id from workspace_members where workspace_id=$1 and user_id=$2',[ca,other])).rows[0].client_id===second,'CA manager retains narrow client-assignment column access')
 await db.query('update workspace_members set client_id=$1 where workspace_id=$2 and user_id=$3',[cl,ca,other]);
 await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user}',false);select set_config('request.jwt.claim.role','service_role',false);`);
 assert((await db.query('select row_count,client_id from exports where id=$1',[exportId])).rows[0].client_id===cl,'large CA export binds the snapshot to the caller assigned client');
 assert((await db.query('select count(*)::int count from export_snapshot_rows where export_id=$1',[exportId])).rows[0].count===1,'large export materializes one stable client-scoped row');
}
