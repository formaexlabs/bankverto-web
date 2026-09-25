import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function GET(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').limit(1).single();
 if(!workspace)return NextResponse.json({error:'Workspace not found'},{status:404});
 const {data,error}=await supabase.from('categories').select('id,name,kind').or('workspace_id.is.null,workspace_id.eq.'+workspace.id).order('name');
 if(error)return NextResponse.json({error:'Failed to load categories'},{status:500});
 return NextResponse.json({categories:data||[]});
}
