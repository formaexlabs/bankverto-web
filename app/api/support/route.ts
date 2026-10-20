import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
export async function GET(){const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});const {data,error}=await s.from('support_requests').select('id,kind,message,status,response,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);return error?NextResponse.json({error:'Requests could not load.'},{status:503}):NextResponse.json({requests:data})}
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});
 const b=await request.json().catch(()=>null);
 if(!['support','access','correction','deletion','objection','billing'].includes(b?.kind)||typeof b?.message!=='string'||b.message.trim().length<10||b.message.length>4000)
  return NextResponse.json({error:'Choose a request type and provide 10–4,000 characters.'},{status:400});
 const id=b.requestId;
 if(id!==undefined&&(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)))
  return NextResponse.json({error:'Invalid request reference. Refresh and try again.'},{status:400});
 const message=b.message.trim();
 const {data,error}=await s.from('support_requests').insert({...(id?{id}:{}),user_id:user.id,kind:b.kind,message}).select('id').single();
 if(!error)return NextResponse.json({id:data.id},{status:201});
 // A response can be lost after commit. A retry must recover that same receipt,
 // without updating a prior request or revealing another customer's reference.
 if(id&&error.code==='23505'){
  const existing=await s.from('support_requests').select('id,kind,message').eq('id',id).eq('user_id',user.id).maybeSingle();
  if(!existing.error&&existing.data){
   if(existing.data.kind===b.kind&&existing.data.message===message)return NextResponse.json({id:existing.data.id});
   return NextResponse.json({error:'This request was already recorded. Check Your requests before starting a different request.'},{status:409});
  }
 }
 return NextResponse.json({error:'Request could not be saved. Check Your requests before retrying.'},{status:503});
}
// The old editable single-response API is retired. Replies now append immutable
// support_ticket_messages via /api/support/messages under ticket-participant RLS.
export async function PATCH(){return NextResponse.json({error:'Use the ticket conversation endpoint.'},{status:410})}
