import fs from 'node:fs';

export async function run(db,assert,{user,ws}){
 await db.exec('reset role');
 const migration=fs.readdirSync('supabase/migrations').find(name=>name.endsWith('_synchronize_corrected_counterparty_labels.sql'));
 await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));
 const doc=(await db.query('select id from documents where workspace_id=$1 order by id limit 1',[ws])).rows[0].id;
 const tx=(await db.query(`insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction,running_balance,merchant_raw,description,merchant_name,merchant_name_source,identity_type,payment_rail,transaction_type,transaction_label)
 values($1,$2,'2026-10-01',100,'INR','debit',900,'SentIMPS123456789012Prof Sachi/Bank/Note','Printed narration','Prof. Sachi','statement_evidence','counterparty','imps','transfer','IMPS transfer to Prof. Sachi') returning id`,[ws,doc])).rows[0].id;
 const financial=async()=> (await db.query('select transaction_date,amount::text,currency,direction,running_balance::text,merchant_raw,description from transactions where id=$1',[tx])).rows[0];
 const before=await financial();
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 await db.exec("set role authenticated;select set_config('request.jwt.claim.role','authenticated',false)");
 const result=(await db.query("select update_transaction_review($1,$2) result",[tx,{merchant_name:'Prof. Sachin'}])).rows[0].result;
 assert(result.merchant_name==='Prof. Sachin','manual name correction keeps every confirmed letter');
 assert(result.transaction_label==='IMPS transfer to Prof. Sachin','manual correction returns the matching full-name label immediately');
 assert(result.merchant_name_source==='manual','manual correction retains manual provenance');
 assert(JSON.stringify(await financial())===JSON.stringify(before),'name and label edits preserve all canonical source and financial fields');
 await db.query("select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',false)");
 try{await db.query('select update_transaction_review($1,$2)',[tx,{merchant_name:'Foreign change'}]);throw Error('unexpected success')}
 catch(error){assert(error.message.includes('transaction_access_denied'),'foreign workspace identity corrections remain denied');}
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 await db.exec('reset role');
 await db.query("update transactions set direction='credit',transaction_type='refund' where id=$1",[tx]);
 await db.exec('set role authenticated');
 const refund=(await db.query('select update_transaction_review($1,$2) result',[tx,{merchant_name:'Example Full Legal Name Limited'}])).rows[0].result;
 assert(refund.transaction_label==='Refund received from Example Full Legal Name Limited','refund labels preserve the complete identity and credit direction');
 const longName='A'.repeat(300);
 const long=(await db.query('select update_transaction_review($1,$2) result',[tx,{merchant_name:longName}])).rows[0].result;
 assert(long.merchant_name===longName&&long.transaction_label==='Refund','long confirmed names are not clipped to fit a readable label');
 await db.exec('reset role');
 assert(!(await db.query("select has_function_privilege('anon','public.sync_counterparty_label_on_name_change()','execute') ok")).rows[0].ok,'label trigger is not a public anonymous RPC');
 assert(!(await db.query("select has_function_privilege('authenticated','public.sync_counterparty_label_on_name_change()','execute') ok")).rows[0].ok,'label trigger cannot be invoked as a standalone signed-in RPC');
 await db.query("update transactions set identity_type='account',transaction_label='Transfer to card' where id=$1",[tx]);
 await db.query("update transactions set merchant_name='Card 1234' where id=$1",[tx]);
 assert((await db.query('select transaction_label from transactions where id=$1',[tx])).rows[0].transaction_label==='Transfer to card','account identities keep their structured event label');
 await db.query('insert into document_review_signoffs(document_id,workspace_id,signed_by) values($1,$2,$3)',[doc,ws,user]);
 await db.exec('set role authenticated');
 try{await db.query('select update_transaction_review($1,$2)',[tx,{merchant_name:'Locked change'}]);throw Error('unexpected success')}
 catch(error){assert(error.message.includes('review_period_locked'),'name and label corrections cannot bypass a statement review lock');}
 await db.exec('reset role');
 await db.query('delete from document_review_signoffs where document_id=$1',[doc]);
 assert(!(await db.query("select has_function_privilege('anon','public.update_transaction_review(uuid,jsonb)','execute') ok")).rows[0].ok,'anonymous callers still cannot invoke the name correction RPC');
 await db.query('delete from transactions where id=$1',[tx]);
}
