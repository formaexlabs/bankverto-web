import fs from 'node:fs';
export async function run(db,assert){
 await db.exec("reset role;select set_config('request.jwt.claim.role','service_role',false)");
 // The historical fixture omits the invitation RPC; test its public ACL too.
 await db.exec("create or replace function public.accept_ca_invitation(text) returns uuid language sql as $$select null::uuid$$;grant execute on function public.accept_ca_invitation(text) to authenticated;");
 const before=(await db.query('select count(*)::int n from ca_document_requests')).rows[0].n;
 await db.exec(fs.readFileSync('supabase/migrations/20261005140000_retire_requests_and_invitations.sql','utf8'));
 assert((await db.query('select count(*)::int n from ca_document_requests')).rows[0].n===before,'retiring document requests preserves historical records');
 for(const table of ['ca_document_requests','workspace_invites']){
  for(const operation of ['SELECT','INSERT','UPDATE','DELETE'])assert(!(await db.query('select has_table_privilege($1,$2,$3) allowed',['authenticated',table,operation])).rows[0].allowed,`${table}: ${operation} is withdrawn from browser accounts`);
 }
 assert(!(await db.query("select has_function_privilege('authenticated','accept_ca_invitation(text)','EXECUTE') allowed")).rows[0].allowed,'old invitation tokens cannot grant membership');
 assert((await db.query("select count(*)::int n from billing_plans where features ? 'document_requests'")).rows[0].n===0,'plans do not advertise the removed request feature');
 assert((await db.query("select count(*)::int n from plan_feature_entitlements where feature_key='document_requests' and enabled")).rows[0].n===0,'request entitlement mirrors are disabled');
 const doc=(await db.query('select id,workspace_id,uploaded_by from documents limit 1')).rows[0];
 try{await db.query("insert into documents(workspace_id,uploaded_by,status,upload_request_id) values($1,$2,'uploaded',gen_random_uuid())",[doc.workspace_id,doc.uploaded_by]);throw Error('accepted retired request')}catch(e){assert(e.message.includes('document_requests_removed'),'crafted document intake cannot revive request workflows')}
}
