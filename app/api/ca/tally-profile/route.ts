import {NextResponse} from 'next/server';
import {workflowContext} from '@/lib/workflow-context';
import {validateTallyLedgers} from '@/lib/tally-ledgers';

async function context(request:Request){
 const ctx=await workflowContext(request,true);
 if('error' in ctx)return ctx;
 if(!ctx.ca||!ctx.clientId)return {error:NextResponse.json({error:'Choose one client.'},{status:400})} as const;
 const feature=await ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:'tally_compatible_exports'});
 if(feature.error||feature.data!==true)return {error:NextResponse.json({error:'Tally settings require an eligible CA plan.'},{status:feature.error?503:403})} as const;
 return ctx;
}
export async function GET(request:Request){
 const ctx=await context(request);if('error' in ctx)return ctx.error;
 const result=await ctx.s.from('ca_tally_profiles').select('company,bank_ledger,suspense_ledger,ledgers,enforce_company_name').eq('workspace_id',ctx.workspaceId).eq('client_id',ctx.clientId).maybeSingle();
 if(result.error)return NextResponse.json({error:'Could not load client Tally settings.'},{status:503});
 return NextResponse.json({profile:result.data},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
 const ctx=await context(request);if('error' in ctx)return ctx.error;
 const payload=await request.json().catch(()=>null);
 if(!payload||typeof payload.bankLedger!=='string'||typeof payload.suspenseLedger!=='string'||(payload.company!==undefined&&typeof payload.company!=='string')||(payload.enforceCompanyName!==undefined&&typeof payload.enforceCompanyName!=='boolean'))return NextResponse.json({error:'Enter valid bank and suspense ledger names.'},{status:400});
 const company=typeof payload.company==='string'?payload.company.trim():'';
 const enforceCompanyName=typeof payload.enforceCompanyName==='boolean'?payload.enforceCompanyName:null;
 let ledgers;
 try{ledgers=validateTallyLedgers(payload.ledgers)}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Invalid ledger list.'},{status:400})}
 const result=await ctx.s.rpc('save_ca_tally_profile',{p_workspace:ctx.workspaceId,p_client:ctx.clientId,p_company:company,p_bank:payload.bankLedger,p_suspense:payload.suspenseLedger,p_ledgers:ledgers,p_enforce_company_name:enforceCompanyName});
 if(result.error)return NextResponse.json({error:'Could not save settings. Select exact bank and suspense ledgers in the imported chart.'},{status:409});
 return NextResponse.json({ok:true});
}
