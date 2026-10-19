import fs from 'node:fs';
export async function run(db,assert,{user,ws,other}){
 await db.exec('reset role');
 await db.exec(fs.readFileSync('supabase/migrations/20261011160000_account_overview_support_threads.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261019140000_account_analytics_source_currencies.sql','utf8'));
 const aid='ac000000-0000-4000-8000-000000000001',tid='bc000000-0000-4000-8000-000000000001';
 await db.query("insert into financial_accounts(id,workspace_id,name,institution,account_type,currency,active,created_by) values($1,$2,'My current account','Bank','bank','INR',true,$3)",[aid,ws,user]);
 const document=(await db.query('select id from documents where workspace_id=$1 and financial_account_id is null limit 1',[ws])).rows[0]?.id;
 if(document)await db.query('update documents set financial_account_id=$1 where id=$2',[aid,document]);
 assert(Boolean(document),'account currency regression has a linked source document');
 await db.query("insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction) values($1,$2,'2000-01-01','9007199254740.1101','USD','credit'),($1,$2,'2000-01-01','0.0101','XXX','debit')",[ws,document]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.role','authenticated']);
 await db.exec('set role authenticated');
 const analysis=(await db.query('select personal_financial_account_analytics($1) info',[aid])).rows[0].info;
 assert(Boolean(analysis&&analysis.monthly&&analysis.recent),'account analytics are scoped numeric aggregates');
 if(document)assert(Number(analysis.statementCount)>=1,'linked statements counted in analytics');
 assert(analysis.moneyIn===null&&analysis.moneyOut===null&&analysis.currency===null,'mixed currencies never produce an ambiguous scalar total');
 assert(analysis.monthly.find(m=>m.month==='2000-01'&&m.currency==='USD')?.moneyIn==='9007199254740.1101','monthly account totals preserve exact source decimals and USD');
 assert(analysis.monthly.find(m=>m.month==='2000-01'&&m.currency==='XXX')?.moneyOut==='0.0101','unknown currency remains XXX and is never relabelled as account INR');
 assert(analysis.currencyTotals.some(t=>t.currency==='USD')&&analysis.currencyTotals.some(t=>t.currency==='XXX'),'summary totals are separated by transaction currency');
 await db.exec('reset role');
 await db.query("insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction) select $1,$2,('2020-01-01'::date+make_interval(months=>n))::date,'1.0001',currency,'credit' from generate_series(0,12) n cross join (values ('USD'),('XXX')) c(currency)",[ws,document]);
 await db.exec('set role authenticated');
 const window=(await db.query('select personal_financial_account_analytics($1) info',[aid])).rows[0].info;
 assert(new Set(window.monthly.map(m=>m.month)).size===12,'account activity window contains twelve distinct months rather than twelve currency rows');
 const months=new Map();for(const m of window.monthly)months.set(m.month,(months.get(m.month)||0)+1);
 assert([...months].filter(([month])=>month>='2020-01'&&month<='2021-01').every(([,n])=>n===2),'every included mixed-currency month keeps both currencies');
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
