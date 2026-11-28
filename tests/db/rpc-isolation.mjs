import fs from 'node:fs';
export async function run(db,assert){
 const covered=new Set();
 const catalog=JSON.parse(fs.readFileSync(new URL('./fixtures/authenticated-rpc-review.json',import.meta.url),'utf8'));
 assert(catalog.length===60&&new Set(catalog.map(x=>x.signature)).size===60,'all 60 focused authenticated RPC signatures classified individually');
 await db.exec('reset role');
 // Fill only schema metadata absent from the older synthetic fixture. This is
 // an authorization harness, not a substitute for full PostgreSQL replay.
 const columns=JSON.parse(fs.readFileSync(new URL('./fixtures/rpc-catalog-columns.json',import.meta.url),'utf8'));
 const known=(await db.query("select table_name,column_name from information_schema.columns where table_schema='public'")).rows;
 const tables=new Set(known.map(x=>x.table_name)),keys=new Set(known.map(x=>x.table_name+'.'+x.column_name));
 const identifier=value=>'"'+value.replaceAll('"','""')+'"';
 const columnType=c=>c.data_type==='USER-DEFINED'?'public.'+identifier(c.udt_name):c.data_type==='ARRAY'?identifier(c.udt_name.slice(1))+'[]':c.data_type==='character'?'character(3)':c.data_type;
 for(const table of new Set(columns.map(x=>x.table_name)))if(!tables.has(table)){
  await db.exec('create table public.'+identifier(table)+' ('+columns.filter(x=>x.table_name===table).map(c=>identifier(c.column_name)+' '+columnType(c)).join(',')+')');
 }
 for(const c of columns)if(tables.has(c.table_name)&&!keys.has(c.table_name+'.'+c.column_name))await db.exec('alter table public.'+identifier(c.table_name)+' add column '+identifier(c.column_name)+' '+columnType(c));
 await db.exec("create unique index if not exists rpc_fixture_personal_owner on public.workspaces(owner_id) where workspace_type='personal';create unique index if not exists rpc_fixture_membership on public.workspace_members(workspace_id,user_id)");
 if(!(await db.query("select to_regprocedure('public.assert_financial_document_unlocked(uuid,date)') as fn")).rows[0].fn){
  await db.exec("create function public.assert_financial_document_unlocked(p_document uuid,p_date date default null) returns void language plpgsql as $begin return;end;$;");
 }
 for(const entry of catalog){
  assert(entry.classification==='user_facing'&&!entry.anon_execute&&entry.authorization.length>0,entry.signature+' has explicit authenticated guard review');
  await db.exec(entry.definition);
  await db.exec('revoke all on function public.'+entry.signature+' from public,anon;grant execute on function public.'+entry.signature+' to authenticated');
 }
 await db.exec(fs.readFileSync(new URL('./fixtures/functions/record_signup_consent-current.sql',import.meta.url),'utf8'));
 const owner='a1000000-0000-4000-8000-000000000001',outsider='a1000000-0000-4000-8000-000000000002';
 const personal='a2000000-0000-4000-8000-000000000001',practice='a2000000-0000-4000-8000-000000000002';
 const document='a3000000-0000-4000-8000-000000000001',job='a3000000-0000-4000-8000-000000000002',caDocument='a3000000-0000-4000-8000-000000000003';
 const client='a4000000-0000-4000-8000-000000000001',account='a4000000-0000-4000-8000-000000000002';
 const transaction='a5000000-0000-4000-8000-000000000001',invoice='a5000000-0000-4000-8000-000000000002',ticket='a5000000-0000-4000-8000-000000000003';
 await db.query(`insert into auth.users(id,email,raw_user_meta_data) values($1,'owner@synthetic.invalid',$3),($2,'outsider@synthetic.invalid',$3)`,[owner,outsider,JSON.stringify({terms_accepted:true,adult_confirmed:true,terms_version:'2026-10-23',privacy_version:'2026-10-23'})]);
 await db.query(`insert into workspaces(id,owner_id,name,workspace_type) values($1,$3,'Synthetic personal','personal'),($2,$3,'Synthetic practice','ca')`,[personal,practice,owner]);
 await db.query(`insert into workspace_members(workspace_id,user_id,role) values($1,$3,'user'),($2,$3,'admin')`,[personal,practice,owner]);
 await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[owner]);
 await db.exec("select set_config('request.jwt.claim.role','service_role',false)");
 await db.query(`insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'failed')`,[document,personal,owner]);
 await db.query(`insert into processing_jobs(id,document_id,workspace_id,status,attempts) values($1,$2,$3,'queued',0)`,[job,document,personal]);
 await db.query(`insert into ca_clients(id,workspace_id,name,status) values($1,$2,'Synthetic client','active')`,[client,practice]);
 await db.query(`insert into documents(id,workspace_id,uploaded_by,status) values($1,$2,$3,'failed')`,[caDocument,practice,owner]);
 await db.query('insert into client_documents(document_id,client_id) values($1,$2)',[caDocument,client]);
 await db.query(`insert into financial_accounts(id,workspace_id,name,account_type,currency,active,created_by) values($1,$2,'Synthetic bank','bank','INR',true,$3)`,[account,personal,owner]);
 await db.query(`insert into transactions(id,document_id,workspace_id,transaction_date,amount,currency,direction,merchant_raw) values($1,$2,$3,'2026-09-13',10,'INR','debit','Synthetic shop')`,[transaction,document,personal]);
 await db.query(`insert into ca_invoices(id,workspace_id,client_id,invoice_number,counterparty,invoice_date,amount,currency,direction,created_by) values($1,$2,$3,'synthetic-audit','Synthetic shop','2026-09-13',10,'INR','payable',$4)`,[invoice,practice,client,owner]);
 await db.query(`insert into support_requests(id,user_id,kind,message,status) values($1,$2,'support','Synthetic isolation check','open')`,[ticket,owner]);
 await db.query(`insert into export_schedules(workspace_id,requested_by,format,frequency,enabled,next_run_at) values($1,$2,'csv','daily',true,now()+interval '1 day')`,[practice,owner]);
 await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[owner]);
 await db.exec("select set_config('request.jwt.claim.role','authenticated',false);set role authenticated");
 const ownerEntitlements=(await db.query('select * from get_effective_personal_entitlements($1)',[owner])).rows;
 assert(ownerEntitlements.length<=1&&ownerEntitlements.every(row=>typeof row.plan_code==='string'),'owner can read only their own effective personal entitlements');
 const ownerUsage=(await db.query('select * from get_monthly_personal_usage($1)',[owner])).rows;
 assert(ownerUsage.length===1&&Number(ownerUsage[0].upload_count)>=0&&Number(ownerUsage[0].page_count)>=0,'owner can read their own monthly personal usage');
 assert(typeof (await db.query('select can_upload() allowed')).rows[0].allowed==='boolean','caller-scoped upload eligibility remains callable');
 await db.exec('reset role');
 await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[outsider]);
 await db.exec("select set_config('request.jwt.claim.role','authenticated',false);set role authenticated");
 for(const name of ['current_personal_plan','get_effective_personal_entitlements','get_monthly_personal_usage']){
  const rows=(await db.query(`select * from ${name}($1)`,[owner])).rows;
  covered.add(name);
  assert(rows.every(row=>Object.values(row).every(v=>v===null||v===0||v==='0')),name+' does not disclose another user plan or usage');
 }
 for(const [name,id] of [['can_access_ca_client',client],['can_access_ca_document',caDocument],['can_manage_financial_workspace',personal],['is_ca_workspace_manager',practice],['is_workspace_member',practice]]){
  covered.add(name);
  assert((await db.query(`select ${name}($1) allowed`,[id])).rows[0].allowed===false,name+' rejects existing foreign resources');
 }
 covered.add('has_plan_feature');
 assert((await db.query(`select has_plan_feature($1,$2,'csv_export') allowed`,[owner,personal])).rows[0].allowed===false,'feature helper rejects foreign user and workspace');
 const denied=[
  ['assign_ca_document_client',[caDocument,client]],['confirm_ca_invoice_match',[invoice,transaction]],
  ['create_ca_invoice',[practice,client,'foreign-new','Synthetic shop','2026-09-13',null,'10','INR','payable']],
  ['delete_ca_invoice',[invoice]],['delete_personal_financial_account',[account]],['disable_export_schedule',[practice]],
  ['enforce_ca_workspace_limits',[practice,true,false]],['get_ca_invoice_payment_candidates',[practice,invoice,0]],['finish_ca_client_deletion',[practice,client,[]]],
  ['finish_ca_workspace_deletion',[practice,[]]],['get_ca_workspace_usage',[practice]],['get_platform_security_summary',[]],
  ['personal_financial_account_analytics',[account]],['post_support_ticket_message',[ticket,'Foreign reply']],
  ['prepare_ca_client_deletion',[practice,client]],['prepare_ca_workspace_deletion',[practice,'Synthetic practice']],
  ['prepare_consented_statement_upload',['a6000000-0000-4000-8000-000000000001',personal,'synthetic.csv','text/csv',100,'a'.repeat(64),'2026-10-15-source-deletion-4',null,null]],
  ['prepare_processing_dispatch',[job]],['prepare_transaction_export',[personal,'csv',null,null,null]],
  ['remove_ca_invoice_match',[invoice]],['rename_ca_workspace',[practice,'Foreign name']],['save_export_schedule',[practice,'daily','csv',client]],
  ['set_document_deletion_intent',[document,true]],['set_document_financial_account',[document,account]],
  ['set_document_review_scope',[document,'Synthetic account','2026-09-01','2026-09-30']],
  ['set_document_review_signoff',[document,true,null]],['set_personal_transaction_recurring',[transaction,true,true]],['set_review_period',[personal,null,account,'2026-09-01','2026-09-30',true,null]],
  ['set_support_ticket_status',[ticket,'closed']],['set_transaction_allocations',[transaction,JSON.stringify([])]],
  ['set_transaction_link',[transaction,transaction,'transfer']],['suggest_ca_invoice_matches',[invoice]],
  ['update_personal_financial_account',[account,'Foreign name',null,'bank','INR',null,true]],
  ['update_transaction_review',[transaction,JSON.stringify({description:'Foreign update'})]],
 ];
 for(const [name,args] of denied){
  covered.add(name);
  let message='';try{await db.query(`select ${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args)}catch(error){message=error.message}
  assert(/access_denied|not_found|manager_required|owner_required/.test(message),name+' denies foreign read/mutation before changing data: '+message);
 }
 covered.add('fail_transaction_export_dispatch');
 assert((await db.query('select fail_transaction_export_dispatch($1) allowed',[job])).rows[0].allowed===false,'export dispatch recovery cannot affect a foreign/missing export');
 // Actor-only RPCs have no foreign user parameter; verify their output/creation scope.
 const ownWorkspace=(await db.query('select ensure_personal_workspace() id')).rows[0].id;covered.add('ensure_personal_workspace');
 const ownPractice=(await db.query("select create_ca_workspace('Synthetic outsider practice') id")).rows[0].id;covered.add('create_ca_workspace');
 const ownAccount=(await db.query("select create_personal_financial_account('Synthetic own bank',null,'bank','INR',null) id")).rows[0].id;covered.add('create_personal_financial_account');
 assert((await db.query("select accept_current_legal_terms('2026-10-23','2026-10-23',true) allowed")).rows[0].allowed===true,'legal terms recorded for current actor');covered.add('accept_current_legal_terms');
 assert((await db.query('select is_admin() allowed')).rows[0].allowed===false,'new unrelated user is not platform owner');covered.add('is_admin');
 assert(typeof (await db.query('select can_upload() allowed')).rows[0].allowed==='boolean','upload eligibility uses current actor');covered.add('can_upload');
 assert((await db.query("select consume_api_quota('api') allowed")).rows[0].allowed===true,'quota charged to current actor');covered.add('consume_api_quota');
 assert((await db.query('select * from get_user_ca_workspaces()')).rows.every(x=>x.workspace_id!==practice),'CA listing excludes foreign practice');covered.add('get_user_ca_workspaces');
 for(const [name,args] of [['get_personal_budget_summary',[null]],['get_personal_recurring_insights',[null,null]],['personal_analytics',[null,null,null]],['personal_budget_planning',[null]]]){
  const result=(await db.query(`select * from ${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args)).rows;
  assert(!JSON.stringify(result).includes(personal)&&!JSON.stringify(result).includes(practice),name+' excludes foreign workspace identifiers');covered.add(name);
 }
 await db.exec('reset role');
 const recurringState=(await db.query('select coalesce(recurring,false) recurring,coalesce(subscription,false) subscription from transactions where id=$1',[transaction])).rows[0];
 assert(recurringState.recurring===false&&recurringState.subscription===false,'foreign recurring classification remains unchanged');
 assert((await db.query('select owner_id from workspaces where id=$1',[ownWorkspace])).rows[0].owner_id===outsider,'personal workspace created for current actor');
 assert((await db.query('select owner_id from workspaces where id=$1',[ownPractice])).rows[0].owner_id===outsider,'CA workspace created for current actor');
 assert((await db.query('select workspace_id from financial_accounts where id=$1',[ownAccount])).rows[0].workspace_id===ownWorkspace,'financial account belongs to current actor');
 assert((await db.query('select user_id from api_rate_buckets where user_id=$1',[outsider])).rows.every(x=>x.user_id===outsider),'quota rows belong to current actor');
 assert((await db.query('select name from workspaces where id=$1',[practice])).rows[0].name==='Synthetic practice','foreign workspace remains unchanged');
 assert((await db.query('select amount=10 unchanged from transactions where id=$1',[transaction])).rows[0].unchanged===true,'foreign canonical amount remains unchanged');
 const exportId='a7000000-0000-4000-8000-000000000001',link='a7000000-0000-4000-8000-000000000002',credit='a7000000-0000-4000-8000-000000000003';
 await db.query("insert into exports(id,workspace_id,client_id,requested_by,format,status,storage_path,expires_at) values($1,$2,$3,$4,'csv','completed','synthetic/export.csv',now()+interval '1 day')",[exportId,practice,client,owner]);
 await db.query("insert into transactions(id,document_id,workspace_id,transaction_date,amount,currency,direction,merchant_raw) values($1,$2,$3,'2026-09-13',10,'INR','credit','Synthetic refund')",[credit,document,personal]);
 await db.query("insert into transaction_links(id,workspace_id,debit_id,credit_id,kind,created_by) values($1,$2,$3,$4,'refund',$5)",[link,personal,transaction,credit,owner]);
 await db.query('update ca_clients set deletion_started_at=now() where id=$1',[client]);
 await db.query('update workspaces set deletion_started_at=now() where id=$1',[practice]);
 await db.exec('set role authenticated');
 for(const name of ['can_download_transaction_export','can_remove_client_export','can_remove_workspace_export']){
  assert((await db.query(`select ${name}('synthetic/export.csv') allowed`)).rows[0].allowed===false,name+' denies existing foreign export path');covered.add(name);
 }
 let message='';try{await db.query('select remove_transaction_link($1)',[link])}catch(error){message=error.message}
 assert(/access_denied/.test(message),'remove_transaction_link denies existing foreign link');covered.add('remove_transaction_link');
 await db.exec('reset role');
 const missing=catalog.map(x=>x.signature.split('(')[0]).filter(name=>!covered.has(name));
 assert(missing.length===0,'runtime isolation/actor-scope case exists for every classified RPC: '+missing.join(', '));

}
