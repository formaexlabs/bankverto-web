import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function scope(ticketId:string){
 if(!UUID.test(ticketId))return null;
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return null;
 const {data:ticket,error}=await s.from('support_requests').select('id,user_id,status,kind,created_at').eq('id',ticketId).maybeSingle();
 if(error||!ticket)return null;return{s,user,ticket};
}
export async function GET(request:Request){
 const id=new URL(request.url).searchParams.get('ticketId')||'';
 const ctx=await scope(id);if(!ctx)return NextResponse.json({error:'Ticket not found.'},{status:404});
 const {data,error}=await ctx.s.from('support_ticket_messages').select('id,ticket_id,author_role,body,created_at').eq('ticket_id',id).order('created_at',{ascending:true}).limit(250);
 if(error)return NextResponse.json({error:'Could not load ticket conversation.'},{status:503});
 return NextResponse.json({messages:data||[],status:ctx.ticket.status},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
 const data=await request.json().catch(()=>null),id=data?.ticketId;
 const ctx=await scope(id);if(!ctx)return NextResponse.json({error:'Ticket not found.'},{status:404});
 if(typeof data?.message!=='string'||data.message.trim().length<2||data.message.length>4000)
  return NextResponse.json({error:'Provide 2–4,000 characters.'},{status:400});
 const {data:messageId,error}=await ctx.s.rpc('post_support_ticket_message',{p_ticket:id,p_body:data.message.trim()});
 if(error)return NextResponse.json({error:'Reply could not be recorded.'},{status:503});
 return NextResponse.json({messageId},{status:201});
}
export async function PATCH(request:Request){
 const data=await request.json().catch(()=>null),id=data?.ticketId,status=data?.status;
 const ctx=await scope(id);if(!ctx)return NextResponse.json({error:'Ticket not found.'},{status:404});
 if(!['open','in_progress','resolved','closed'].includes(status))
  return NextResponse.json({error:'Unsupported ticket status.'},{status:400});
 // DB function independently verifies participant role and permitted transitions.
 const {error}=await ctx.s.rpc('set_support_ticket_status',{p_ticket:id,p_status:status});
 if(error)return NextResponse.json({error:'Status change not permitted.'},{status:403});
 return NextResponse.json({ok:true});
}
