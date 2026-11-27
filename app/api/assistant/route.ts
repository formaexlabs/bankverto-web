import {ASSISTANT_NOTICE_VERSION} from '@/lib/legal-policy';
import {indiaCalendarDate} from '@/lib/india';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {suggestBudgetLimits} from '@/lib/budget-template';
import {assistantReply} from '@/lib/assistant-reply';
export const maxDuration=60;
function validDate(value:unknown){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value}
function fallback(question:string,context:any){
 const summaries=context.summaries as any[];
 if(!summaries.some(s=>s.count))return 'No processed transactions fall within these dates. Upload a statement or choose a wider range.';
 if(/recurring|subscription/.test(question.toLowerCase()))return 'Recurring payments need review across multiple statements. This summary does not establish a subscription or a payment schedule.';
 const text=question.toLowerCase();
 if(/cash flow|net cash|net movement/.test(text))return summaries.map(s=>`${s.currency}: money in ${s.inflow}, money out ${s.outflow}, net account movement ${s.net_movement}.`).join('\n\n');
 if(/categor|spend/.test(text))return summaries.map(s=>`${s.currency}: total spending ${s.spending}. Largest spending categories: ${s.categories.slice(0,5).map((item:{name:string;amount:string})=>`${item.name} ${item.amount}`).join(', ')||'none'}.`).join('\n\n');
 return summaries.map(s=>`${s.currency==='XXX'?'Unidentified currency':s.currency}: ${s.count} transactions. Money in ${s.inflow}; money out ${s.outflow}; actual spending ${s.spending}; net account movement ${s.net_movement}. Largest spending categories: ${s.categories.slice(0,5).map((x:any)=>`${x.name} ${x.amount}`).join(', ')||'none'}.`).join('\n\n');
}
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:'Authentication required'},{status:401});
 const body=await request.json().catch(()=>null);const question=typeof body?.question==='string'?body.question.trim():'';
 const budgetTemplate=body?.intent==='budget_template';
 if(body?.useAI!==undefined&&typeof body.useAI!=='boolean')return NextResponse.json({error:'Choose whether to use AI.'},{status:400});
 if(body?.useAI===true&&body?.aiNoticeVersion!==ASSISTANT_NOTICE_VERSION)return NextResponse.json({error:'Review the current AI processing notice before sending an AI request.'},{status:400});
 if(!budgetTemplate&&(!question||question.length>1200))return NextResponse.json({error:'Enter a question of up to 1,200 characters.'},{status:400});
 const monthStart=new Date(indiaCalendarDate().slice(0,7)+'-01T00:00:00Z');
 const budgetEnd=new Date(monthStart);budgetEnd.setUTCDate(0);
 const budgetStart=new Date(monthStart);budgetStart.setUTCMonth(budgetStart.getUTCMonth()-2);
 const from=budgetTemplate?budgetStart.toISOString().slice(0,10):body?.from||null;
 const to=budgetTemplate?budgetEnd.toISOString().slice(0,10):body?.to||null;
 if([from,to].some(v=>v&&(!validDate(v)))||from&&to&&from>to)return NextResponse.json({error:'Invalid date range.'},{status:400});
 const {data:w}=await s.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').maybeSingle();if(!w)return NextResponse.json({error:'Workspace not found.'},{status:404});
 const [{data:basic,error:accessError},{data:advanced},{data:longRange},{data:latest}]=await Promise.all([
  s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:w.id,p_feature_key:'basic_money_assistant'}),
  s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:w.id,p_feature_key:'advanced_money_assistant'}),
  s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:w.id,p_feature_key:'long_range_money_assistant'}),
  s.from('transactions').select('transaction_date').eq('workspace_id',w.id).order('transaction_date',{ascending:false}).limit(1).maybeSingle(),
 ]);
 if(accessError||basic!==true)return NextResponse.json({error:'Money Assistant is unavailable for this workspace.'},{status:403});
 const historyDays=longRange===true?3650:advanced===true?730:90;
 const tier=longRange===true?'pro':advanced===true?'advanced':'basic';
 const anchor=to||latest?.transaction_date||indiaCalendarDate();
 const anchorDate=new Date(anchor+'T00:00:00Z');
 const floorDate=new Date(anchorDate);floorDate.setUTCDate(floorDate.getUTCDate()-(historyDays-1));
 const effectiveFrom=from||floorDate.toISOString().slice(0,10);
 const effectiveTo=to||anchor;
 if(from){
  const span=Math.floor((Date.parse(effectiveTo+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000)+1;
  if(span>historyDays)return NextResponse.json({error:longRange===true?'Choose a date range of 10 years or less.':advanced===true?'Plus Money Assistant supports up to 2 years per question. Pro supports long-range history.':'Free Money Assistant supports up to 90 days per question. Plus supports up to 2 years.'},{status:403});
 }
 const rate=await s.rpc('consume_api_quota',{p_bucket:tier==='pro'?'assistant_pro':tier==='advanced'?'assistant_advanced':'assistant_basic'});if(rate.error)return NextResponse.json({error:'Could not verify assistant capacity. Please retry.'},{status:503});if(rate.data!==true)return NextResponse.json({error:'Too many Money Assistant requests. Wait a minute and try again.'},{status:429});
 const first=await s.rpc('personal_analytics',{p_from:effectiveFrom,p_to:effectiveTo});if(first.error)return NextResponse.json({error:'Financial data could not load. Check the dates and retry.'},{status:503});
 const currencies=first.data.currencies as string[];if(currencies.length>20)return NextResponse.json({error:'Choose a smaller date range with fewer currencies.'},{status:400});
 const summaries=[first.data];for(const currency of currencies.filter(c=>c!==first.data.currency)){const r=await s.rpc('personal_analytics',{p_from:effectiveFrom,p_to:effectiveTo,p_currency:currency});if(r.error)return NextResponse.json({error:'Financial data could not load.'},{status:503});summaries.push(r.data)}
 if(budgetTemplate){
  const [categories, existing, advancedBudgets]=await Promise.all([
   s.from('categories').select('id,name,kind').or(`workspace_id.is.null,workspace_id.eq.${w.id}`),
   s.from('personal_budgets').select('currency,category_id').eq('workspace_id',w.id).eq('active',true),
   s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:w.id,p_feature_key:'advanced_budgeting'}),
  ]);
  if(categories.error||existing.error||advancedBudgets.error)return NextResponse.json({error:'Budget categories could not load.'},{status:503});
  const limits=suggestBudgetLimits(summaries,categories.data||[],[effectiveFrom.slice(0,7),effectiveTo.slice(0,7)])
   .filter(limit=>!existing.data?.some(budget=>budget.currency===limit.currency&&budget.category_id===limit.categoryId));
  const availableSlots=advancedBudgets.data===true?limits.length:Math.max(0,3-(existing.data?.length||0));
  return NextResponse.json({limits,availableSlots,from:effectiveFrom,to:effectiveTo});
 }
 const context={summaries,date_range:{from:effectiveFrom,to:effectiveTo},assistant_tier:tier,history_days:historyDays,scope:'This answer uses processed personal transactions within your plan\'s history limit. Currencies are shown separately. Spending excludes transfers, cash withdrawals, investments and reversals. Money in and money out include account movements.'};
 const deterministic=fallback(question,context);
 let result:unknown;
 if(body?.useAI===true){
  try{
   const recentFrom=new Date(Math.max(Date.parse(effectiveFrom+'T00:00:00Z'),Date.parse(effectiveTo+'T00:00:00Z')-1095*86400000)).toISOString().slice(0,10);
   const [budgets,accounts,recurring,planning]=await Promise.all([
    s.rpc('personal_budget_planning',{p_month:indiaCalendarDate().slice(0,7)+'-01'}),
    s.from('financial_accounts').select('account_type,currency,active').eq('workspace_id',w.id).limit(100),
    s.rpc('get_personal_recurring_insights',{p_from:recentFrom,p_to:effectiveTo}),
    s.from('personal_planning_records').select('kind,currency,current_amount::text,target_amount::text,target_date,as_of').eq('workspace_id',w.id).limit(100),
   ]);
   // Do not send names, account identifiers, bank references or raw narrations.
   const compactSummaries=summaries.map(a=>({currency:a.currency,count:a.count,inflow:a.inflow,outflow:a.outflow,spending:a.spending,net_movement:a.net_movement,categories:(a.categories||[]).slice(0,15).map((c:{name:string;amount:string})=>({name:c.name,amount:c.amount}))}));
   const compactBudgets=Array.isArray(budgets.data)?budgets.data.slice(0,30).map(b=>({category:b.category_name,currency:b.currency,monthly_limit:b.monthly_limit,spent:b.spent,remaining:b.remaining})):null;
   const compactRecurring=Array.isArray(recurring.data)?recurring.data.slice(0,30).map((r,i)=>({series:i+1,currency:r.currency,latest_amount:r.latest_amount,previous_amount:r.previous_amount,latest_date:r.latest_date,interval_days:r.interval_days})):null;
   if(!budgets.error&&!accounts.error&&!recurring.error&&!planning.error){
    const {answerMoneyAssistant}=await import('@/lib/processing/workers-ai.mjs');
    result=await answerMoneyAssistant(question,{summaries:compactSummaries,date_range:context.date_range,scope:context.scope,budgets:compactBudgets,accounts:accounts.data,recurring:compactRecurring,planning:planning.data},AbortSignal.timeout(45_000));
   }
  }catch{/* Provider or context failure preserves the calculated local answer. */}
 }
 const reply=assistantReply(result,deterministic,{from:effectiveFrom,to:effectiveTo,historyDays,tier});
 return NextResponse.json({
  ...reply,
  aiStatus:body?.useAI===true?(reply.provider==='cloudflare_workers_ai'?'completed':'provider_unavailable'):'not_requested',
 });
}
