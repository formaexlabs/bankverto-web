import fs from 'node:fs';
export async function run(db,assert,{user}){
 await db.exec(fs.readFileSync('supabase/migrations/20261004175000_atomic_ca_workspace_creation.sql','utf8'));
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 const result=await db.query("select create_ca_workspace('  Synthetic practice  ') id");
 const id=result.rows[0].id;
 const workspace=(await db.query('select name,owner_id,workspace_type from workspaces where id=$1',[id])).rows[0];
 assert(workspace.owner_id===user&&workspace.workspace_type==='ca'&&workspace.name==='Synthetic practice','CA practice creation preserves authenticated ownership and trims its name');
 assert((await db.query('select role from workspace_members where workspace_id=$1 and user_id=$2',[id,user])).rows[0].role==='admin','CA owner receives the valid workspace-scoped admin role');
 assert((await db.query("select count(*)::int count from audit_logs where workspace_id=$1 and actor_id=$2 and action='ca_workspace_created'",[id,user])).rows[0].count===1,'practice creation records one atomic audit entry');
 await db.exec('grant insert on ca_clients to authenticated;set role authenticated');
 await db.exec('reset role');
 await db.exec(fs.readFileSync('supabase/migrations/20261004180500_fix_ca_client_insert_returning.sql','utf8'));
 await db.exec('set role authenticated');
 const client=(await db.query("insert into ca_clients(workspace_id,name,status) values($1,'New client','active') returning id",[id])).rows[0];
 assert(Boolean(client?.id),'CA manager can create a client and read the inserted row');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",['99999999-9999-4999-8999-999999999999']);
 assert((await db.query('select id from ca_clients where id=$1',[client.id])).rows.length===0,'client creation fix preserves foreign-identity isolation');
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 for(const name of [null,'x',' '.repeat(3),'x'.repeat(101)]){
  try{await db.query('select create_ca_workspace($1)',[name]);throw Error('invalid name accepted')}catch(e){assert(e.message==='invalid_workspace_name','invalid practice name is rejected')}
 }
 await db.exec("select set_config('request.jwt.claim.sub','',false)");
 try{await db.query("select create_ca_workspace('Unauthorized')");throw Error('anonymous practice accepted')}catch(e){assert(e.message==='authentication_required','anonymous callers cannot create a practice')}
}
