import fs from 'node:fs';
export async function run(db,assert,{user,other}){
 await db.exec('reset role');
 await db.exec(fs.readFileSync('supabase/migrations/20261011190000_single_platform_admin.sql','utf8'));
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.role','authenticated']);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 await db.exec('set role authenticated');
 assert(!(await db.query('select public.is_admin() allowed')).rows[0].allowed,'before owner designation no one can view Admin');
 try{await db.query('select * from bankverto_internal.platform_admin_owner');throw Error('owner table was readable')}
 catch(e){assert(/permission denied/.test(e.message),'other users cannot read the platform owner identity')}
 try{await db.query('update public.profiles set role=$1 where id=$2',['admin',user]);throw Error('user promoted self')}
 catch(e){assert(/permission denied/.test(e.message),'browser cannot update its own role')}
 await db.exec('reset role');
 try{await db.query('update public.profiles set role=$1 where id=$2',['admin',user]);throw Error('owner promotion bypassed designation')}
 catch(e){assert(/platform_admin_owner_not_designated/.test(e.message),'privileged role promotion blocked until owner is explicitly approved')}
 await db.query('insert into bankverto_internal.platform_admin_owner(user_id) values($1)',[user]);
 await db.query('update public.profiles set role=$1 where id=$2',['admin',user]);
 await db.exec('set role authenticated');
 assert((await db.query('select public.is_admin() allowed')).rows[0].allowed,'approved single admin receives access');
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',other]);
 assert(!(await db.query('select public.is_admin() allowed')).rows[0].allowed,'foreign account cannot access Admin');
 await db.exec('reset role');
 try{await db.query('update public.profiles set role=$1 where id=$2',['admin',other]);throw Error('second admin role set')}
 catch(e){assert(/platform_admin_owner_not_designated/.test(e.message),'second admin role is prohibited even for database-writer')}
 assert((await db.query("select count(*)::int n from public.profiles where role='admin'")).rows[0].n===1,'only one platform-admin profile can exist');
 assert((await db.query('select count(*)::int n from bankverto_internal.platform_admin_owner')).rows[0].n===1,'owner designation is singleton');
 await db.query('update public.profiles set role=$1 where id=$2',['user',user]);
 await db.exec('set role authenticated');
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 assert(!(await db.query('select public.is_admin() allowed')).rows[0].allowed,'revoke admin role immediately revokes access');
 await db.exec('reset role');
 await db.query('update public.profiles set role=$1 where id=$2',['admin',user]);
 try{
  await db.exec('begin');
  await db.query('update bankverto_internal.platform_admin_owner set user_id=$1',[other]);
  await db.query('update public.profiles set role=$1 where id=$2',['admin',other]);
  throw Error('unique index allowed two administrators');
 }catch(e){assert(/duplicate key|unique constraint/.test(e.message),'unique partial index blocks two admin profiles even during owner reassignment');await db.exec('rollback')}
 await db.query('update public.profiles set role=$1 where id=$2',['user',user]);
 await db.query('delete from bankverto_internal.platform_admin_owner where user_id=$1',[user]);
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',user]);
 await db.exec('set role authenticated');
 assert(!(await db.query('select public.is_admin() allowed')).rows[0].allowed,'tests return to zero authorized admins');
 await db.exec('reset role');
 console.log('PASS unique owner identity, unforgeable admin role, deny-by-default and role revocation');
}
