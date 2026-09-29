import {NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {verifyRazorpayWebhook} from '@/lib/razorpay';
export async function POST(request:Request){
 if(Number(request.headers.get('content-length')||0)>1_000_000)return NextResponse.json({error:'Payload too large.'},{status:413});
 const raw=await request.text();if(raw.length>1_000_000)return NextResponse.json({error:'Payload too large.'},{status:413});
 const signature=request.headers.get('x-razorpay-signature'),id=request.headers.get('x-razorpay-event-id')?.trim();
 try{if(!signature||!verifyRazorpayWebhook(raw,signature))return NextResponse.json({error:'Invalid signature.'},{status:401})}catch{return NextResponse.json({error:'Webhook authentication unavailable.'},{status:503})}
 let event;try{event=JSON.parse(raw)}catch{return NextResponse.json({error:'Invalid payload.'},{status:400})}
 if(!id||id.length>200||typeof event.event!=='string'||!Number.isSafeInteger(event.created_at)||!event.payload||typeof event.payload!=='object')return NextResponse.json({error:'Invalid event.'},{status:400});
 try{const result=await createAdminClient().rpc('apply_billing_webhook',{p_event_id:id,p_event_name:event.event,p_created_at:event.created_at,p_payload:event.payload});if(result.error)throw Error('billing_webhook_transaction_failed');return NextResponse.json(result.data)}catch{return NextResponse.json({error:'Webhook processing failed; retry required.'},{status:500})}
}
