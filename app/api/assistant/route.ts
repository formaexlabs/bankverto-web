import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
function fallback(question:string,context:any){
 const summaries=context.summaries as any[];
 if(!summaries.some(s=>s.count))return 'There are no processed transactions in this date range. Upload a statement or widen the dates to begin.';
 if(/recurring|subscription/.test(question.toLowerCase()))return 'Recurring payments need review across multiple statements. This summary does not establish a subscription or a payment schedule.';
 return summaries.map(s=>`${s.currency==='XXX'?'Unidentified currency':s.currency}: ${s.count} transactions. Money in ${s.inflow}; money out ${s.outflow}; actual spending ${s.spending}; net account movement ${s.net_movement}. Largest spending categories: ${s.categories.slice(0,5).map((x:any)=>`${x.name} ${x.amount}`).join(', ')||'none'}.`).join('\n\n');
}
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:'Authentication required'},{status:401});
 const body=await request.json().catch(()=>null);const question=typeof body?.question==='string'?body.question.trim():'';
 if(!question||question.length>1200)return NextResponse.json({error:'Enter a question of up to 1,200 characters.'},{status:400});
 const from=body?.from||null,to=body?.to||null;
 if([from,to].some(v=>v&&(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)))||from&&to&&from>to)return NextResponse.json({error:'Invalid date range.'},{status:400});
 const {data:w}=await s.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').maybeSingle();if(!w)return NextResponse.json({error:'Workspace not found.'},{status:404});
 const access=await s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:w.id,p_feature_key:'basic_money_assistant'});if(access.error||access.data!==true)return NextResponse.json({error:'Money Assistant is unavailable for this workspace.'},{status:403});
 const rate=await s.rpc('consume_api_quota',{p_bucket:'assistant'});if(rate.error)return NextResponse.json({error:'Could not verify assistant capacity. Please retry.'},{status:503});if(rate.data!==true)return NextResponse.json({error:'Too many Money Assistant requests. Wait a minute and try again.'},{status:429});
 const first=await s.rpc('personal_analytics',{p_from:from,p_to:to});if(first.error)return NextResponse.json({error:'Financial data could not load. Check the dates and retry.'},{status:503});
 const currencies=first.data.currencies as string[];if(currencies.length>20)return NextResponse.json({error:'Choose a smaller date range with fewer currencies.'},{status:400});
 const summaries=[first.data];for(const currency of currencies.filter(c=>c!==first.data.currency)){const r=await s.rpc('personal_analytics',{p_from:from,p_to:to,p_currency:currency});if(r.error)return NextResponse.json({error:'Financial data could not load.'},{status:503});summaries.push(r.data)}
 const context={summaries,date_range:{from,to},scope:'All processed personal-workspace transactions in the selected date range. Currencies are separate. Spending excludes transfers, cash withdrawals, investments and reversals; money in/out describes account movement.'};
 const deterministic=fallback(question,context);const url=process.env.PROCESSING_API_URL?.replace(/\/$/,''),secret=process.env.PROCESSING_SHARED_SECRET;
 if(!url||!secret)return NextResponse.json({answer:deterministic,provider:'deterministic'});
 try{const r=await fetch(`${url}/v1/assistant`,{method:'POST',headers:{'Content-Type':'application/json','x-processing-secret':secret},body:JSON.stringify({question,context}),cache:'no-store',signal:AbortSignal.timeout(25000)});const d=await r.json();return NextResponse.json(r.ok&&d?.answer?d:{answer:deterministic,provider:'deterministic'})}catch{return NextResponse.json({answer:deterministic,provider:'deterministic'})}
}
