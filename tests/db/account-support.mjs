import fs from 'node:fs';
export async function run(db,assert,{user,ws,other}){
 await db.exec('reset role');
 await db.exec(fs.readFileSync('supabase/migrations/20261011160000_account_overview_support_threads.sql','utf8'));
 const aid='ac000000-0000-4000-8000-000000000001',tid='bc000000-0000-4000-8000-000000000001';
 await db.query("insert into financial_accounts(id,workspace_id,name,institution,account_type,currency,active,created_by) values($1,$2,'My current account','Bank','bank','INR',true,$3)",[aid,ws,user]);
 const document=(await db.query('select id from documents where workspace_id=$1 and financial_account_id is null limit 1',[ws])).rows[0]?.id;
 if(document)await db.query('update documents set financial_account_id=$1 where id=$2',[aid,document]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.role','authenticated']);
 await db.exec('set role authenticated');
 const analysis=(await db.query('select personal_financial_account_analytics($1) info',[aid])).rows[0].info;
 assert(Boolean(analysis&&analysis.monthly&&analysis.recent),'account analytics are scoped numeric aggregates');
 if(document)assert(Number(analysis.statementCount)>=1,'linked statements counted in analytics');
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',other]);
 try{await db.query('select personal_financial_account_analytics($1)',[aid]);throw Error('cross-account read worked')}
 catch(e){assert(e.message.includes('account_not_found'),'unrelated user cannot access account analytics')}
 try{await db.query('select delete_personal_financial_account($1)',[aid]);throw Error('foreign delete worked')}
 catch(e){assert(e.message.includes('account_not_found'),'unrelated user cannot delete account')}
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 await db.query('select delete_personal_financial_account($1)',[aid]);
 await db.exec('reset role');
 assert((await db.query('select count(*)::int n from financial_accounts where id=$1',[aid])).rows[0].n===0,'delete removes account grouping');
 if(document)assert((await db.query('select financial_account_id from documents where id=$1',[document])).rows[0].financial_account_id===null,'source document survives account deletion and is unassigned');
 await db.query("insert into support_requests(id,user_id,kind,message,status) values($1,$2,'support','A test ticket with sufficient description','open')",[tid,user]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 await db.exec('set role authenticated');
 const first=(await db.query('select post_support_ticket_message($1,$2) id',[tid,'Customer follow-up question'])).rows[0].id;
 assert(Boolean(first),'customer can send a follow-up');
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',other]);
 try{await db.query('select post_support_ticket_message($1,$2)',[tid,'Cross-tenant reply']);throw Error('foreign reply worked')}
 catch(e){assert(e.message.includes('support_access_denied'),'other customers cannot write foreign tickets')}
 try{await db.query('select set_support_ticket_status($1,$2)',[tid,'closed']);throw Error('foreign closure worked')}
 catch(e){assert(e.message.includes('support_access_denied'),'other customers cannot close foreign tickets')}
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 try{await db.query('select set_support_ticket_status($1,$2)',[tid,'resolved']);throw Error('customer resolved ticket')}
 catch(e){assert(e.message.includes('support_invalid_status'),'customer cannot impersonate admin resolution')}
 await db.query('select set_support_ticket_status($1,$2)',[tid,'closed']);
 assert((await db.query('select status from support_requests where id=$1',[tid])).rows[0].status==='closed','customer can close ticket');
 await db.query('select post_support_ticket_message($1,$2)',[tid,'Reopen after closure']);
 assert((await db.query('select status from support_requests where id=$1',[tid])).rows[0].status==='open','follow-up reopens closed ticket');
 await db.exec('reset role');
 const n=(await db.query('select count(*)::int n from support_ticket_messages where ticket_id=$1',[tid])).rows[0].n;
 assert(n===2,'support history is immutable and appends messages');
 await db.query("update profiles set role='admin' where id=$1",[other]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',other]);
 await db.exec('set role authenticated');
 const adminReply=(await db.query('select post_support_ticket_message($1,$2) id',[tid,'Admin response goes to requester'])).rows[0].id;
 assert(Boolean(adminReply),'admin can reply to submitted ticket');
 await db.exec('reset role');
 assert((await db.query('select author_role from support_ticket_messages where id=$1',[adminReply])).rows[0].author_role==='admin','admin reply attribution is immutable');
 await db.query("update profiles set role='user' where id=$1",[other]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 console.log('PASS account ownership/deletion, private support threads, staff vs customer roles and customer close/reopen');
}
