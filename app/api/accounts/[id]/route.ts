import {NextResponse} from 'next/server';
import {loadAccountStatementHealth} from '@/lib/account-statement-health';
import {createClient} from '@/lib/supabase/server';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function context(id:string){
 if(!UUID.test(id))return null;
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();if(!user)return null;
 const {data:workspaceId,error}=await s.rpc('ensure_personal_workspace');
 if(error||!workspaceId)return null;
 const {data:account,error:accountError}=await s.from('financial_accounts').select('id,name,institution,account_type,currency,last4,active').eq('id',id).eq('workspace_id',workspaceId).maybeSingle();
 if(accountError||!account)return null;
 return {s,account,workspaceId};
}
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params,ctx=await context(id);
 if(!ctx)return NextResponse.json({error:'Account not found.'},{status:404});
 const [{data,error},statementHealth]=await Promise.all([ctx.s.rpc('personal_financial_account_analytics',{p_account_id:id}),loadAccountStatementHealth(ctx.s,ctx.workspaceId,id,ctx.account.currency)]);
 if(error)return NextResponse.json({error:'Account analytics are unavailable.'},{status:503});
 return NextResponse.json({account:ctx.account,analytics:data,statementHealth},{headers:{'Cache-Control':'private, no-store'}});
}
export async function DELETE(_:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params,ctx=await context(id);
 if(!ctx)return NextResponse.json({error:'Account not found.'},{status:404});
 const {error}=await ctx.s.rpc('delete_personal_financial_account',{p_account_id:id});
 if(error)return NextResponse.json({error:'Account could not be deleted. Statements are unchanged.'},{status:503});
 return NextResponse.json({deleted:true,statementsPreserved:true});
}
