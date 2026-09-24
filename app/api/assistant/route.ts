import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

function money(n:number){return "₹"+n.toLocaleString("en-IN",{maximumFractionDigits:2});}
function fallback(question:string,ctx:any){
 const q=question.toLowerCase(), income=Number(ctx.income||0), expenses=Number(ctx.expenses||0);
 if(/spend|expense|spent/.test(q)) return `Total expenses in the selected data are ${money(expenses)}. ${(ctx.top_categories||[]).slice(0,5).map((x:any)=>x.name+" "+money(Number(x.amount))).join(", ")}${ctx.top_categories?.length?".":""}`;
 if(/income|earn|salary/.test(q)) return `Total recorded income in the selected data is ${money(income)}.`;
 if(/cash flow|balance|net/.test(q)) return `Recorded net cash flow is ${money(income-expenses)} (income minus expenses).`;
 if(/subscription|recurring/.test(q)) return `Detected recurring/subscription expense volume is approximately ${money(Number(ctx.recurring_expenses||0))}.`;
 return "I can analyze the financial data available in your Bankverto workspace. Ask about spending, income, cash flow, categories, merchants, recurring payments, or subscriptions.";
}

export async function POST(request:Request){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const body=await request.json().catch(()=>null);
 const question=typeof body?.question==="string"?body.question.trim():"";
 if(!question||question.length>1200)return NextResponse.json({error:"Enter a valid question."},{status:400});

 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).eq("workspace_type","personal").limit(1).single();
 if(!workspace)return NextResponse.json({error:"Personal workspace not found."},{status:404});
 const {data:feature}=await supabase.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspace.id,p_feature_key:"basic_money_assistant"});
 if(!feature)return NextResponse.json({error:"Money Assistant is not available for this workspace."},{status:403});

 const {data:rows,error}=await supabase.from("transactions").select("amount,direction,category_id,merchant_name,description,transaction_date,recurring,subscription,transaction_type").eq("workspace_id",workspace.id).order("transaction_date",{ascending:false}).limit(10000);
 if(error)return NextResponse.json({error:"Unable to load financial data."},{status:500});
 const tx=rows||[], income=tx.filter(x=>x.direction==="credit"), expenses=tx.filter(x=>x.direction==="debit");
 const sum=(a:any[])=>a.reduce((n,x)=>n+Number(x.amount||0),0);
 const ids=[...new Set(tx.map(x=>x.category_id).filter(Boolean))] as string[];
 const {data:cats}=ids.length?await supabase.from("categories").select("id,name").in("id",ids):{data:[]};
 const names=new Map((cats||[]).map(x=>[x.id,x.name]));
 const cm=new Map<string,number>(), mm=new Map<string,number>();
 expenses.forEach(x=>{const c=names.get(x.category_id||"")||"Uncategorized";cm.set(c,(cm.get(c)||0)+Number(x.amount||0));const m=x.merchant_name||x.description||"Unknown";mm.set(m,(mm.get(m)||0)+Number(x.amount||0));});
 const recurring=expenses.filter(x=>x.recurring||x.subscription);
 const context={
   currency:"INR",transaction_count:tx.length,income:sum(income),expenses:sum(expenses),net_cash_flow:sum(income)-sum(expenses),
   recurring_expenses:sum(recurring),date_range:{from:tx.at(-1)?.transaction_date||null,to:tx[0]?.transaction_date||null},
   top_categories:[...cm.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([name,amount])=>({name,amount})),
   top_merchants:[...mm.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([name,amount])=>({name,amount})),
   transaction_types:Object.fromEntries(Object.entries(tx.reduce((m:any,x:any)=>{const k=x.transaction_type||"unknown";m[k]=(m[k]||0)+1;return m;},{}))),
 };
 const url=process.env.PROCESSING_API_URL?.replace(/\/$/,"");
 if(!url||!process.env.PROCESSING_SHARED_SECRET)return NextResponse.json({answer:fallback(question,context),provider:"deterministic"});
 try{
   const res=await fetch(`${url}/v1/assistant`,{method:"POST",headers:{"Content-Type":"application/json","x-processing-secret":process.env.PROCESSING_SHARED_SECRET},body:JSON.stringify({question,context}),cache:"no-store"});
   const data=await res.json().catch(()=>null);
   if(!res.ok||!data?.answer) return NextResponse.json({answer:fallback(question,context),provider:"deterministic"});
   return NextResponse.json(data);
 }catch{return NextResponse.json({answer:fallback(question,context),provider:"deterministic"});}
}
