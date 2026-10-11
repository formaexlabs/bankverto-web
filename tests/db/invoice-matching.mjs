import fs from 'node:fs';

export async function run(db,assert,{user}){
 // Production migration against PGlite's assembled schema, not a mock RPC.
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 await db.query("select set_config('request.jwt.claim.role','authenticated',false)");
 await db.exec(fs.readFileSync('supabase/migrations/20261011090000_ca_invoice_matching.sql','utf8'));

 const practice='66666666-6666-4666-8666-666666666666';
 const client='77777777-7777-4777-8777-777777777777';
 const outsider='44444444-4444-4444-8444-444444444444';
 const ownTx=(await db.query(
  "select t.id from transactions t join client_documents cd on cd.document_id=t.document_id where cd.client_id=$1 and t.amount=5.25 and t.currency='INR' and t.direction='debit' limit 1",[client])).rows[0]?.id;
 assert(Boolean(ownTx),'fixture contains a statement transaction linked to CA client');

 const make=(suffix='A',clientId=client,direction='payable',amount='5.25')=>
  db.query('select create_ca_invoice($1,$2,$3,$4,$5,$6,$7::numeric,$8,$9) id',
   [practice,clientId,'DEMO-INV-'+suffix,'Example counterparty',
    '2026-10-01',null,amount,'INR',direction]);

 await db.exec('set role authenticated');
 const created=(await make()).rows[0]?.id;
 assert(Boolean(created),'CA manager creates a manual invoice with atomic audit');
 await db.exec('reset role');
 const firstAudit=(await db.query(
  "select count(*)::int n from audit_logs where entity_id=$1 and action='ca_invoice_created'",[created])).rows[0].n;
 assert(firstAudit===1,'creating invoice inserts audit in same DB transaction');
 await db.exec('set role authenticated');

 const suggestions=(await db.query('select * from suggest_ca_invoice_matches($1)',[created])).rows;
 assert(suggestions.some(x=>x.transaction_id===ownTx),'exact amount, client, direction candidate is returned');
 await db.query('select confirm_ca_invoice_match($1,$2)',[created,ownTx]);
 assert((await db.query('select count(*)::int n from ca_invoice_matches where invoice_id=$1',[created])).rows[0].n===1,'one-to-one confirmed linkage persists');
 await db.exec('reset role');
 assert((await db.query("select count(*)::int n from audit_logs where entity_id=$1 and action='ca_invoice_match_confirmed'",[created])).rows[0].n===1,'match insertion has atomic audit');
 await db.exec('set role authenticated');
 assert((await db.query('select count(*)::int n from suggest_ca_invoice_matches($1)',[created])).rows[0].n===0,'matched transaction no longer suggested');
 try{await db.query('select confirm_ca_invoice_match($1,$2)',[created,ownTx]);throw Error('accepted repeat')}
 catch(e){assert(e.message.includes('invoice_already_matched'),'double confirmation is rejected')}

 const duplicate=(await make('B')).rows[0].id;
 try{await db.query('select confirm_ca_invoice_match($1,$2)',[duplicate,ownTx]);throw Error('accepted double use')}
 catch(e){assert(e.message.includes('transaction_already_matched'),'another invoice cannot reuse a transaction')}
 const wrongDirection=(await make('C',client,'receivable')).rows[0].id;
 try{await db.query('select confirm_ca_invoice_match($1,$2)',[wrongDirection,ownTx]);throw Error('accepted wrong direction')}
 catch(e){assert(e.message.includes('invoice_match_mismatch'),'credit/debit mismatch cannot be confirmed')}
 const wrongAmount=(await make('D',client,'payable','5.26')).rows[0].id;
 try{await db.query('select confirm_ca_invoice_match($1,$2)',[wrongAmount,ownTx]);throw Error('accepted different amount')}
 catch(e){assert(e.message.includes('invoice_match_mismatch'),'different monetary value cannot be matched')}

 await db.query('select remove_ca_invoice_match($1)',[created]);
 assert((await db.query('select count(*)::int n from ca_invoice_matches where invoice_id=$1',[created])).rows[0].n===0,'manager can explicitly unmatch');
 await db.exec('reset role');
 assert((await db.query("select count(*)::int n from audit_logs where entity_id=$1 and action='ca_invoice_match_removed'",[created])).rows[0].n===1,'unmatch is audited atomically');
 await db.exec('set role authenticated');
 await db.query('select delete_ca_invoice($1)',[created]);
 assert((await db.query('select count(*)::int n from ca_invoices where id=$1',[created])).rows[0].n===0,'manager can delete unlinked invoice');
 await db.exec('reset role');
 assert((await db.query("select count(*)::int n from audit_logs where entity_id=$1 and action='ca_invoice_deleted'",[created])).rows[0].n===1,'invoice deletion is audited');
 await db.exec('set role authenticated');

 // Direct table writes are never granted to authenticated sessions.
 try{await db.query("insert into ca_invoices(workspace_id,client_id,invoice_number,counterparty,invoice_date,amount,currency,direction,created_by) values($1,$2,'BYPASS','name','2026-10-01',1,'INR','payable',$3)",[practice,client,user]);throw Error('accepted browser DML')}
 catch(e){assert(/permission denied/i.test(e.message),'browser cannot bypass auditing with direct invoice INSERT')}
 const remaining=(await db.query('select count(*)::int n from ca_invoices')).rows[0].n;
 assert(remaining===3,'manager sees only remaining invoices');

 // CA client account is not an administrator; even a valid guessed invoice ID
 // and client membership may not access the register or the write RPCs.
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
 assert((await db.query('select count(*)::int n from ca_invoices')).rows[0].n===0,'client role cannot read invoices');
 assert((await db.query('select count(*)::int n from ca_invoice_matches')).rows[0].n===0,'client role cannot read matches');
 try{await make('EXTERNAL');throw Error('client created invoice')}
 catch(e){assert(e.message.includes('invoice_access_denied'),'CA client cannot register invoices')}
 try{await db.query('select suggest_ca_invoice_matches($1)',[duplicate]);throw Error('client saw candidates')}
 catch(e){assert(e.message.includes('invoice_access_denied'),'CA client cannot enumerate candidates')}
 try{await db.query('select confirm_ca_invoice_match($1,$2)',[duplicate,ownTx]);throw Error('client matched')}
 catch(e){assert(e.message.includes('invoice_access_denied'),'CA client cannot confirm matches')}

 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
}
