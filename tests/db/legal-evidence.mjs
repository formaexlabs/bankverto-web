import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
export async function run(db,assert,{user,ws}){
 await db.exec('reset role');
 if(!(await db.query("select to_regclass('public.support_requests') as name")).rows[0].name)await db.exec(fs.readFileSync('supabase/migrations/20260927169000_support_requests.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261010110013_legal_evidence_boundaries.sql','utf8'));
 async function reject(sql,args,fragment,label){try{await db.query(sql,args);throw Error('unexpected success')}catch(e){assert(e.message.includes(fragment),label)}}
 await db.exec(`select set_config('request.jwt.claim.sub','${user}',false);select set_config('request.jwt.claim.role','authenticated',false);set role authenticated`);
 const doc=randomUUID(),args=[doc,ws,'ack.csv','text/csv',100,'e'.repeat(64),null,null];
 await reject('select prepare_statement_upload($1,$2,$3,$4,$5,$6,$7,$8)',args,'permission denied','legacy direct upload cannot bypass processing acknowledgement');
 assert((await db.query('select id from documents where id=$1',[doc])).rows.length===0,'blocked legacy upload leaves no prepared document');
 const acknowledged=[...args.slice(0,6),'2026-10-10',null,null];
 const prepare='select prepare_consented_statement_upload($1,$2,$3,$4,$5,$6,$7,$8,$9) result';
 const quotaBefore=(await db.query('select count(*) as count from document_usage')).rows[0].count;
 assert((await db.query('select financial_ai_processing_ready() ready')).rows[0].ready===false,'financial-data permission defaults to unconfirmed');
 await reject(prepare,acknowledged,'financial_processing_permission_required','user acknowledgement alone cannot enable unapproved financial processing');
 assert((await db.query('select id from documents where id=$1',[doc])).rows.length===0,'permission hold creates no document or worker job');
 assert((await db.query('select count(*) as count from document_usage')).rows[0].count===quotaBefore,'permission hold consumes no upload allowance');
 await reject('update financial_processing_permissions set approved=true',[],'permission denied','ordinary accounts cannot approve provider permission');
 await reject('select * from financial_processing_permissions',[],'permission denied','private operator evidence is not visible to ordinary accounts');
 await db.exec('reset role');
 await reject('update financial_processing_permissions set approved=true',[],'check constraint','approval requires a recorded time and evidence reference');
 await db.exec("update financial_processing_permissions set approved=true,confirmed_at=now(),evidence_reference='synthetic-permission-test';set role authenticated");
 assert((await db.query('select financial_ai_processing_ready() ready')).rows[0].ready===true,'operator permission can be confirmed without exposing private evidence');

 assert(!!(await db.query('select prepare_consented_statement_upload($1,$2,$3,$4,$5,$6,$7,$8,$9) result',acknowledged)).rows[0].result.jobId,'atomic consent wrapper still works after revoking underlying client access');
 assert((await db.query('select * from document_processing_consents where document_id=$1',[doc])).rows.length===1,'successful preparation retains its actual acknowledgement');
 const jobId=(await db.query('select id from processing_jobs where document_id=$1',[doc])).rows[0].id;
 const token=(await db.query('select prepare_processing_dispatch($1) token',[jobId])).rows[0].token;
 assert(typeof token==='string'&&token.length===64,'confirmed permission preserves authorised durable dispatch');
 await db.exec('reset role');
 assert((await db.query('select validate_processing_dispatch($1,$2) valid',[jobId,token])).rows[0].valid===true,'confirmed permission validates an existing dispatch token');
 await db.exec('update financial_processing_permissions set approved=false;set role authenticated');
 await reject('select prepare_processing_dispatch($1)',[jobId],'financial_processing_permission_required','retry dispatch is paused when provider permission is revoked');
 await db.exec('reset role');
 assert((await db.query('select validate_processing_dispatch($1,$2) valid',[jobId,token])).rows[0].valid===false,'previously issued token cannot bypass revoked permission');
 await db.exec('set role authenticated');

 for(const column of ['created_at','updated_at','id','status','response'])await reject(`insert into support_requests(user_id,kind,message,${column}) values($1,'objection','Withdraw consent for my document',$2)`,[user,column==='id'?randomUUID():column==='status'?'open':column==='response'?'fabricated':'2099-01-01'],'permission denied','request sender cannot supply '+column);
 const receipt=(await db.query("insert into support_requests(user_id,kind,message) values($1,'objection','Withdraw consent for my document') returning *",[user])).rows[0];
 assert(receipt.status==='open'&&receipt.response===null&&Math.abs(Date.now()-new Date(receipt.created_at).getTime())<60000,'privacy requests retain server-generated receipts and default open status');
 assert((await db.query('update support_requests set status=$1 where id=$2 returning id',['resolved',receipt.id])).rows.length===0,'sender cannot resolve their own request');
 await db.exec('reset role');
 assert((await db.query('select status from support_requests where id=$1',[receipt.id])).rows[0].status==='open','RLS preserves support status when sender attempts an update');
 await db.query('update support_requests set updated_at=$1 where id=$2',['2099-01-01',receipt.id]);
 assert(Math.abs(Date.now()-new Date((await db.query('select updated_at from support_requests where id=$1',[receipt.id])).rows[0].updated_at).getTime())<60000,'support update clock cannot be forged by a supplied timestamp');
 await db.query('delete from documents where id=$1',[doc]);
}
