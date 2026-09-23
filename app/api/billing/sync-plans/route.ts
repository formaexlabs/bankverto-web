import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRazorpayPlan } from "@/lib/razorpay";
export async function POST(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data:profile}=await supabase.from("profiles").select("role").eq("id",user.id).single();if(profile?.role!=="admin")return NextResponse.json({error:"Admin access required"},{status:403});
 const {data:plans}=await supabase.from("billing_plans").select("id,code,name,description,billing_interval,amount_inr_paise,razorpay_plan_id").eq("active",true).in("family",["personal","ca"]).neq("billing_interval","custom").order("sort_order");
 const synced:string[]=[];
 for(const plan of plans||[]){if(plan.razorpay_plan_id||!plan.amount_inr_paise)continue;const created=await createRazorpayPlan({name:`Bankverto ${plan.name} ${plan.billing_interval}`,amountPaise:plan.amount_inr_paise,period:plan.billing_interval as "monthly"|"yearly",description:plan.description||`Bankverto ${plan.name}`});await supabase.from("billing_plans").update({razorpay_plan_id:String(created.id)}).eq("id",plan.id);synced.push(plan.code);}
 return NextResponse.json({synced});
}