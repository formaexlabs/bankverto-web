import {indiaCalendarDate} from '@/lib/india';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {personalCommitments,budgetCommitment} from "@/lib/personal-commitments";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MONEY=/^\d{1,15}(?:\.\d{1,2})?$/;
const CURRENCY=/^[A-Z]{3}$/;

async function context(){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return {error:NextResponse.json({error:"Authentication required"},{status:401})} as const;
 const {data:workspaceId,error}=await s.rpc("ensure_personal_workspace");
 if(error||!workspaceId)return {error:NextResponse.json({error:"Personal workspace unavailable"},{status:503})} as const;
 return {s,user,workspaceId} as const;
}

export async function GET(request:Request){
 const ctx=await context();if("error" in ctx)return ctx.error;
 const month=new URL(request.url).searchParams.get("month");
 if(month&&(!/^\d{4}-\d{2}$/.test(month)||Number(month.slice(5))<1||Number(month.slice(5))>12))return NextResponse.json({error:"Invalid month"},{status:400});
 const [{data,error},{data:advancedBudgeting,error:featureError},{data:categories,error:categoryError}]=await Promise.all([
  ctx.s.rpc("personal_budget_planning",{p_month:`${month||indiaCalendarDate().slice(0,7)}-01`}),
  ctx.s.rpc("has_plan_feature",{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:"advanced_budgeting"}),
  ctx.s.from("categories").select("id,name,kind").or(`workspace_id.is.null,workspace_id.eq.${ctx.workspaceId}`).order("name"),
 ]);
 if(error)return NextResponse.json({error:"Could not load budgets"},{status:500});
 if(featureError||categoryError)return NextResponse.json({error:"Budget categories or plan access could not be verified."},{status:503});
 const today=indiaCalendarDate(),selectedMonth=month||today.slice(0,7);
 const commitments=selectedMonth===today.slice(0,7)?await personalCommitments(ctx.s,ctx.user.id,ctx.workspaceId,today):{status:'historical' as const,rows:[]};
 const budgets=Array.isArray(data)?data.map(b=>({...b,...(commitments.status==='available'?budgetCommitment(commitments.rows,selectedMonth,b):{})})):[];
 return NextResponse.json({budgets,categories:categories||[],workspaceId:ctx.workspaceId,advancedBudgeting:advancedBudgeting===true,activeBudgetLimit:advancedBudgeting===true?null:3,commitmentsStatus:commitments.status});
}

export async function POST(request:Request){
 const ctx=await context();if("error" in ctx)return ctx.error;
 const payload=await request.json().catch(()=>null);
 const batch=Array.isArray(payload?.budgets);
 const items=batch?payload.budgets:[payload];
 if(!items.length||items.length>8)return NextResponse.json({error:"Choose 1–8 budget limits."},{status:400});
 const rows=[];
 for(const body of items){
  const name=typeof body?.name==="string"?body.name.trim():"";
  const categoryId=typeof body?.categoryId==="string"&&body.categoryId?body.categoryId:null;
  const monthlyLimit=typeof body?.monthlyLimit==="string"?body.monthlyLimit.trim():String(body?.monthlyLimit??"");
  const currency=typeof body?.currency==="string"?body.currency.trim().toUpperCase():"";
  if(name.length<1||name.length>120)return NextResponse.json({error:"Budget name must be 1–120 characters."},{status:400});
  if(categoryId&&!UUID.test(categoryId))return NextResponse.json({error:"Invalid category."},{status:400});
  if(!MONEY.test(monthlyLimit)||Number(monthlyLimit)<=0)return NextResponse.json({error:"Enter a valid monthly limit."},{status:400});
  if(!CURRENCY.test(currency))return NextResponse.json({error:"Use a three-letter currency code."},{status:400});
  if(categoryId){
   const {data:category,error:categoryError}=await ctx.s.from("categories").select("id,kind").eq("id",categoryId).or(`workspace_id.is.null,workspace_id.eq.${ctx.workspaceId}`).maybeSingle();
   if(categoryError)return NextResponse.json({error:"Budget category could not be verified."},{status:503});
   if(!category||category.kind!=="expense")return NextResponse.json({error:"Choose an expense category available in this workspace."},{status:400});
  }
  rows.push({workspace_id:ctx.workspaceId,category_id:categoryId,name,monthly_limit:monthlyLimit,currency,created_by:ctx.user.id,rollover:body?.rollover===true});
 }
 const {data,error}=await ctx.s.from("personal_budgets").insert(rows).select("id");
 if(error){
  if(error.message.includes("advanced_budgeting_required"))return NextResponse.json({error:"Rollover budgets require Personal Plus or higher.",code:"plan_required"},{status:403});
  if(error.code==="23505")return NextResponse.json({error:"A budget already exists for that category and currency."},{status:409});
  if(error.message.includes("budget_plan_required"))return NextResponse.json({error:"Your plan does not include budgets."},{status:403});
  if(error.message.includes("basic_budget_limit_reached"))return NextResponse.json({error:"Free includes up to 3 active budgets. Upgrade to Plus for unlimited active budgets."},{status:403});
  return NextResponse.json({error:"Could not create budget."},{status:500});
 }
 return NextResponse.json(batch?{ids:data.map(row=>row.id)}:{id:data[0].id},{status:201});
}

export async function PATCH(request:Request){
 const ctx=await context();if("error" in ctx)return ctx.error;
 const body=await request.json().catch(()=>null) as {id?:unknown;name?:unknown;monthlyLimit?:unknown;active?:unknown;rollover?:unknown}|null;
 const id=typeof body?.id==="string"?body.id:"";
 if(!UUID.test(id))return NextResponse.json({error:"Invalid budget."},{status:400});
 const patch:Record<string,unknown>={};
 if(typeof body?.name==="string"){const name=body.name.trim();if(!name||name.length>120)return NextResponse.json({error:"Budget name must be 1–120 characters."},{status:400});patch.name=name;}
 if(body?.monthlyLimit!==undefined){const value=typeof body.monthlyLimit==="string"?body.monthlyLimit.trim():String(body.monthlyLimit);if(!MONEY.test(value)||Number(value)<=0)return NextResponse.json({error:"Enter a valid monthly limit."},{status:400});patch.monthly_limit=value;}
 if(typeof body?.rollover==="boolean")patch.rollover=body.rollover;
 if(typeof body?.active==="boolean")patch.active=body.active;
 if(!Object.keys(patch).length)return NextResponse.json({error:"No changes supplied."},{status:400});
 const {data,error}=await ctx.s.from("personal_budgets").update(patch).eq("id",id).eq("workspace_id",ctx.workspaceId).select("id").maybeSingle();
 if(error){
  if(error.message.includes("advanced_budgeting_required"))return NextResponse.json({error:"Rollover budgets require Personal Plus or higher.",code:"plan_required"},{status:403});
  if(error.message.includes("basic_budget_limit_reached"))return NextResponse.json({error:"Free includes up to 3 active budgets. Upgrade to Plus for unlimited active budgets."},{status:403});
  return NextResponse.json({error:"Could not update budget."},{status:500});
 }
 if(!data)return NextResponse.json({error:"Budget not found."},{status:404});
 return NextResponse.json({ok:true});
}

export async function DELETE(request:Request){
 const ctx=await context();if("error" in ctx)return ctx.error;
 const id=new URL(request.url).searchParams.get("id")||"";
 if(!UUID.test(id))return NextResponse.json({error:"Invalid budget."},{status:400});
 const {data,error}=await ctx.s.from("personal_budgets").delete().eq("id",id).eq("workspace_id",ctx.workspaceId).select("id").maybeSingle();
 if(error)return NextResponse.json({error:"Could not delete budget."},{status:500});
 if(!data)return NextResponse.json({error:"Budget not found."},{status:404});
 return NextResponse.json({ok:true});
}

