import {NextResponse} from "next/server";
import {personalWorkspaceContext} from "@/lib/personal-workspace-context";
import {sweepUnassignedStatementsForAccount} from "@/lib/personal-accounts";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TYPES=new Set(["bank","credit_card","cash","wallet","investment","other"]);

export async function GET(request?:Request){
 const ctx=await personalWorkspaceContext();if("error" in ctx)return ctx.error;
 const [{data:accounts,error},{data:entitlements,error:planError},{data:isAdmin,error:adminError}]=await Promise.all([
  ctx.s.from("financial_accounts").select("id,name,institution,account_type,currency,last4,active,created_at,updated_at").eq("workspace_id",ctx.workspaceId).order("active",{ascending:false}).order("created_at"),
  ctx.s.rpc("get_effective_personal_entitlements",{p_user_id:ctx.user.id}),
  ctx.s.rpc("is_admin")
 ]);
 if(error)return NextResponse.json({error:"Could not load accounts."},{status:500});
 // PostgREST row limits can truncate a document list. Use head-only exact
 // counts for each account and never render a failed count as zero.
 const accountRows=accounts||[];
 const counts=new Map<string,number>();
 const includeHealth=request&&new URL(request.url).searchParams.get("include")==="statement-health";
 const health=new Map<string,unknown>();
 for(let start=0;start<accountRows.length;start+=8){
  const batch=accountRows.slice(start,start+8);
  const results=await Promise.all(batch.map(account=>ctx.s.from("documents")
   .select("id",{count:"exact",head:true})
   .eq("workspace_id",ctx.workspaceId)
   .eq("financial_account_id",account.id)));
  for(let index=0;index<batch.length;index++){
   const {count,error:countError}=results[index];
   if(countError||!Number.isSafeInteger(count)||count===null||count<0){
    return NextResponse.json({error:"Statement counts could not be verified. Retry loading accounts."},{status:503});
   }
   counts.set(batch[index].id,count);
  }
  if(includeHealth){
   const {loadAccountStatementHealth}=await import('@/lib/account-statement-health');
   const values=await Promise.all(batch.map(account=>loadAccountStatementHealth(ctx.s,ctx.workspaceId,account.id,account.currency).catch(()=>null)));
   batch.forEach((account,index)=>{const h=values[index];health.set(account.id,h?{year:h.year,through:h.through,missingMonths:h.missingMonths,unknownPeriods:h.unknownPeriods,balance:h.balance,balanceDate:h.balanceDate}:null);});
  }
 }
 const plan=Array.isArray(entitlements)?entitlements[0]:null;
 const known=!planError&&!adminError&&Boolean(plan);
 const limit=known&&!isAdmin
  ?plan.plan_code==='personal_pro'||plan.plan_code==='personal_pro_annual'?null
   :plan.plan_code==='personal_plus'||plan.plan_code==='personal_plus_annual'?4:1
  :null;
 return NextResponse.json({accounts:(accounts||[]).map(a=>({...a,statementCount:counts.get(a.id)||0,...(includeHealth?{statementHealth:health.get(a.id)??null}:{})})),
  capacity:{limit,known,planCode:plan?.plan_code||null}},{headers:{"Cache-Control":"private, no-store"}});

}

export async function POST(request:Request){
 const ctx=await personalWorkspaceContext();if("error" in ctx)return ctx.error;
 const body=await request.json().catch(()=>null) as {name?:unknown;institution?:unknown;accountType?:unknown;currency?:unknown;last4?:unknown}|null;
 const name=typeof body?.name==="string"?body.name.trim():"";
 const institution=typeof body?.institution==="string"?body.institution.trim():null;
 const accountType=typeof body?.accountType==="string"?body.accountType:"bank";
 const currency=typeof body?.currency==="string"?body.currency.trim().toUpperCase():"INR";
 const last4=typeof body?.last4==="string"&&body.last4.trim()?body.last4.trim():null;
 if(!name||name.length>120)return NextResponse.json({error:"Account name must be 1–120 characters."},{status:400});
 if(!TYPES.has(accountType))return NextResponse.json({error:"Invalid account type."},{status:400});
 if(!/^[A-Z]{3}$/.test(currency))return NextResponse.json({error:"Use a three-letter currency code."},{status:400});
 if(institution&&institution.length>160)return NextResponse.json({error:"Institution name is too long."},{status:400});
 if(last4&&!/^[A-Za-z0-9]{2,8}$/.test(last4))return NextResponse.json({error:"Account suffix must be 2–8 letters or numbers."},{status:400});
 const {data,error}=await ctx.s.rpc("create_personal_financial_account",{p_name:name,p_institution:institution,p_account_type:accountType,p_currency:currency,p_last4:last4});
 if(error){
  if(error.message.includes("multiple_accounts_plan_required"))return NextResponse.json({error:"You have reached the active financial-account limit for your plan. Archive an account or compare plans."},{status:403});
  return NextResponse.json({error:"Could not create account."},{status:500});
 }
 const sweep=typeof data==="string"
  ?await sweepUnassignedStatementsForAccount(ctx.s,ctx.workspaceId,data).catch(()=>({linkedCount:0,linkedDocumentIds:[]}))
  :{linkedCount:0,linkedDocumentIds:[]};
 return NextResponse.json({id:data,linkedStatements:sweep.linkedCount},{status:201});
}

export async function PATCH(request:Request){
 const ctx=await personalWorkspaceContext();if("error" in ctx)return ctx.error;
 const body=await request.json().catch(()=>null) as {id?:unknown;name?:unknown;institution?:unknown;accountType?:unknown;currency?:unknown;last4?:unknown;active?:unknown}|null;
 const id=typeof body?.id==="string"?body.id:"";const name=typeof body?.name==="string"?body.name.trim():"";
 const institution=typeof body?.institution==="string"?body.institution.trim():null;const accountType=typeof body?.accountType==="string"?body.accountType:"bank";
 const currency=typeof body?.currency==="string"?body.currency.trim().toUpperCase():"";const last4=typeof body?.last4==="string"&&body.last4.trim()?body.last4.trim():null;
 if(!UUID.test(id)||!name||name.length>120||!TYPES.has(accountType)||!/^[A-Z]{3}$/.test(currency)||institution&&institution.length>160||last4&&!/^[A-Za-z0-9]{2,8}$/.test(last4))return NextResponse.json({error:"Invalid account details."},{status:400});
 const {error}=await ctx.s.rpc("update_personal_financial_account",{p_account_id:id,p_name:name,p_institution:institution,p_account_type:accountType,p_currency:currency,p_last4:last4,p_active:body?.active!==false});
 if(error)return NextResponse.json({error:error.message.includes("account_not_found")?"Account not found.":error.message.includes("multiple_accounts_plan_required")?"Your current plan has reached its limit of active personal accounts. Archive an existing account or compare plans.":"Could not update account."},{status:error.message.includes("account_not_found")?404:error.message.includes("multiple_accounts_plan_required")?403:500});
 return NextResponse.json({ok:true});
}
