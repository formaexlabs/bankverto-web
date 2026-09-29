import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});
 const {data:members,error:memberError}=await s.rpc('get_user_ca_workspaces');if(memberError)return NextResponse.json({error:'Could not resolve workspace.'},{status:503});
 const id=requestedCAWorkspace(request);const w=id?(members||[]).find((x:any)=>x.workspace_id===id):(members||[])[0];if(!w)return NextResponse.json({error:'Workspace not found.'},{status:404});
 const {data,error}=await s.from('categories').select('id,name,kind').or('workspace_id.is.null,workspace_id.eq.'+w.workspace_id).order('name');if(error)return NextResponse.json({error:'Could not load categories.'},{status:503});return NextResponse.json({categories:data||[]});
}
