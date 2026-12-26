'use server';

import {revalidatePath} from 'next/cache';
import {recordAudit} from '@/lib/audit';
import {createClient} from '@/lib/supabase/server';
import {filterRangeError} from '@/lib/transaction-filters';

export type BulkTransactionFilters={
  q?:string;
  review?:boolean;
  flow?:'credit'|'debit'|'';
  from?:string;
  to?:string;
  min?:string;
  max?:string;
};

export type BulkActionResult={
  ok:boolean;
  updatedCount:number;
  failedCount:number;
  skippedCount:number;
  error?:string;
  message:string;
};

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CHUNK_SIZE=150;
const MAX_MATCHING_SCAN=5000;
const FALLBACK_CONCURRENCY=8;

function isMissingRpcError(error:{code?:string;message?:string}|null|undefined):boolean{
  if(!error)return false;
  const code=String(error.code||'');
  const msg=String(error.message||'');
  return code==='PGRST202'||code==='42883'||msg.includes('Could not find the function')||msg.includes('does not exist');
}

async function runWithConcurrency<T>(items:T[],limit:number,worker:(item:T)=>Promise<void>){
  let index=0;
  const runners=Array.from({length:Math.min(Math.max(limit,1),items.length)},async()=>{
    while(index<items.length){
      const current=index++;
      await worker(items[current]);
    }
  });
  await Promise.all(runners);
}

async function resolveWorkspaceContext(supabase:Awaited<ReturnType<typeof createClient>>,caWorkspaceId?:string|null){
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return {error:'Sign in required to update transactions.'} as const;

  if(caWorkspaceId){
    if(!UUID_RE.test(caWorkspaceId))return {error:'Invalid workspace.'} as const;
    const {data:caWorkspaces,error:caError}=await supabase.rpc('get_user_ca_workspaces');
    if(caError)return {error:'Could not verify workspace access. Please retry.'} as const;
    const match=(Array.isArray(caWorkspaces)?caWorkspaces:[]).find(
      (w:{workspace_id?:string;role?:string})=>w.workspace_id===caWorkspaceId
    );
    if(!match||!['owner','admin'].includes(String(match.role||''))){
      return {error:'You do not have permission to update transactions in this workspace.'} as const;
    }
    return {user,workspaceId:caWorkspaceId,isPersonal:false} as const;
  }

  const {data:workspaceId,error}=await supabase.rpc('ensure_personal_workspace');
  if(error||!workspaceId)return {error:'Workspace unavailable. Refresh and try again.'} as const;
  return {user,workspaceId:String(workspaceId),isPersonal:true} as const;
}

async function fetchMatchingIds(
  supabase:Awaited<ReturnType<typeof createClient>>,
  workspaceId:string,
  filters:BulkTransactionFilters,
  onlyUnreviewed:boolean
):Promise<{ids:string[];truncated:boolean;error?:string}>{
  const q=(filters.q||'').trim().slice(0,200);
  const flow=filters.flow==='credit'||filters.flow==='debit'?filters.flow:'';
  const from=filters.from||'';
  const to=filters.to||'';
  const min=filters.min||'';
  const max=filters.max||'';
  const validationError=filterRangeError({from,to,min,max});
  if(validationError)return {ids:[],truncated:false,error:validationError};

  const ids:string[]=[];
  const pageSize=500;
  let offset=0;
  let truncated=false;

  while(ids.length<MAX_MATCHING_SCAN){
    let query=supabase
      .from('transactions')
      .select('id')
      .eq('workspace_id',workspaceId)
      .order('transaction_date',{ascending:false})
      .order('id',{ascending:false})
      .range(offset,offset+pageSize-1);

    if(q){
      const safe=q.replace(/[%_]/g,'');
      if(safe){
        query=query.or(
          `merchant_name.ilike.%${safe}%,merchant_raw.ilike.%${safe}%,description.ilike.%${safe}%,bank_reference.ilike.%${safe}%`
        );
      }
    }
    if(filters.review||onlyUnreviewed){
      query=query.or('review_required.eq.true,category_review_required.eq.true,merchant_name_incomplete.eq.true');
    }
    if(flow)query=query.eq('direction',flow);
    if(from)query=query.gte('transaction_date',from);
    if(to)query=query.lte('transaction_date',to);

    const {data,error}=await query;
    if(error)return {ids:[],truncated:false,error:'Could not load matching transactions. Please retry.'};
    const batch=Array.isArray(data)?data:[];
    if(!batch.length)break;

    const minNum=min.trim()===''?null:Number(min);
    const maxNum=max.trim()===''?null:Number(max);
    const needsAmountFilter=(minNum!==null&&Number.isFinite(minNum))||(maxNum!==null&&Number.isFinite(maxNum));

    if(needsAmountFilter){
      // Fall back to exact RPC pagination when amount bounds are active
      ids.length=0;
      let page=1;
      while(ids.length<MAX_MATCHING_SCAN){
        const res=await supabase.rpc('search_personal_transactions',{
          p_page:page,
          p_page_size:100,
          p_query:q||null,
          p_review_only:Boolean(filters.review||onlyUnreviewed),
          p_direction:flow||null,
          p_from:from||null,
          p_to:to||null,
          p_min_amount:min||null,
          p_max_amount:max||null,
        });
        if(res.error)return {ids:[],truncated:false,error:'Could not load filtered transactions. Please retry.'};
        const payload=(res.data&&typeof res.data==='object'?res.data:{}) as {count?:number;rows?:Array<{id?:string}>};
        const rows=Array.isArray(payload.rows)?payload.rows:[];
        for(const row of rows){
          if(row?.id&&UUID_RE.test(row.id))ids.push(row.id);
        }
        const total=Number(payload.count||0);
        if(page*100>=total||!rows.length)break;
        page+=1;
        if(ids.length>=MAX_MATCHING_SCAN){truncated=true;break;}
      }
      break;
    }

    for(const row of batch){
      if(row?.id&&UUID_RE.test(String(row.id)))ids.push(String(row.id));
    }
    if(batch.length<pageSize)break;
    offset+=pageSize;
    if(ids.length>=MAX_MATCHING_SCAN){truncated=true;break;}
  }

  return {ids:Array.from(new Set(ids)),truncated};
}

function chunkArray<T>(items:T[],size:number):T[][]{
  const chunks:T[][]=[];
  for(let i=0;i<items.length;i+=size)chunks.push(items.slice(i,i+size));
  return chunks;
}

/**
 * Bulk mark transactions reviewed without overwriting user-edited categories or names.
 * Executes via Server Action so no new Vercel serverless route is created.
 */
export async function bulkMarkReviewedAction(input:{
  ids?:string[];
  scope:'selected'|'all_matching';
  filters?:BulkTransactionFilters;
  onlyUnreviewed?:boolean;
  caWorkspaceId?:string|null;
}):Promise<BulkActionResult>{
  const supabase=await createClient();
  const ctx=await resolveWorkspaceContext(supabase,input.caWorkspaceId);
  if('error' in ctx){
    const errMsg=ctx.error||'Sign in required.';
    return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:errMsg,message:errMsg};
  }

  let targetIds:string[]=[];
  if(input.scope==='all_matching'){
    if(!ctx.isPersonal){
      const msg='Bulk review across all matching rows is currently available in personal ledgers.';
      return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:msg,message:msg};
    }
    const fetched=await fetchMatchingIds(supabase,ctx.workspaceId,input.filters||{},Boolean(input.onlyUnreviewed));
    if(fetched.error){
      return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:fetched.error,message:fetched.error};
    }
    targetIds=fetched.ids;
  }else{
    const raw=Array.isArray(input.ids)?input.ids:[];
    targetIds=Array.from(new Set(raw.filter(id=>typeof id==='string'&&UUID_RE.test(id))));
  }

  if(!targetIds.length){
    return {ok:true,updatedCount:0,failedCount:0,skippedCount:0,message:'No matching transactions to mark reviewed.'};
  }

  let updatedCount=0;
  let failedCount=0;
  let blockedByCategoryReview=false;
  let lastError='';
  let bulkRpcAvailable=true;

  // Update in safe chunks; NEVER include category_id or merchant_name so user edits are untouched.
  for(const chunk of chunkArray(targetIds,CHUNK_SIZE)){
    if(bulkRpcAvailable){
      const bulkRpc=await supabase.rpc('bulk_mark_transactions_reviewed',{
        p_workspace_id:ctx.workspaceId,
        p_transaction_ids:chunk,
      });
      if(!bulkRpc.error&&bulkRpc.data&&typeof bulkRpc.data==='object'){
        const payload=bulkRpc.data as {updated_count?:number;failed_count?:number};
        updatedCount+=Number(payload.updated_count||0);
        failedCount+=Number(payload.failed_count||0);
        continue;
      }
      if(isMissingRpcError(bulkRpc.error)){
        bulkRpcAvailable=false;
      }else if(bulkRpc.error){
        lastError=String(bulkRpc.error.message||'');
      }
    }

    const {data,error}=await supabase
      .from('transactions')
      .update({
        review_required:false,
        category_review_required:false,
        merchant_name_incomplete:false,
      })
      .eq('workspace_id',ctx.workspaceId)
      .in('id',chunk)
      .select('id');

    if(!error){
      const chunkUpdated=Array.isArray(data)?data.length:0;
      updatedCount+=chunkUpdated;
      failedCount+=Math.max(chunk.length-chunkUpdated,0);
      continue;
    }

    // Fallback to bounded-concurrent per-row RPC. Only count a row as updated if the returned row
    // actually has review_required === false (DB trigger keeps review_required=true while
    // category_review_required stays true).
    lastError=String(error.message||'');
    await runWithConcurrency(chunk,FALLBACK_CONCURRENCY,async id=>{
      const rpc=await supabase.rpc('update_transaction_review',{
        p_transaction_id:id,
        p_patch:{review_required:false},
      });
      if(rpc.error){
        failedCount+=1;
        if(!lastError)lastError=String(rpc.error.message||'');
        return;
      }
      const row=(rpc.data&&typeof rpc.data==='object'?rpc.data:{}) as {review_required?:boolean};
      if(row.review_required===false){
        updatedCount+=1;
      }else{
        failedCount+=1;
        blockedByCategoryReview=true;
      }
    });
  }

  await recordAudit(supabase,{
    workspaceId:ctx.workspaceId,
    action:'transactions_bulk_reviewed',
    entityType:'transaction',
    entityId:targetIds[0]||null,
    metadata:{scope:input.scope,requested:targetIds.length,updated:updatedCount,failed:failedCount},
  });

  revalidatePath('/transactions');
  revalidatePath('/dashboard');

  if(updatedCount===0&&failedCount>0){
    const errMsg=lastError.includes('review_period_locked')
      ?'These transactions belong to a locked review period. Reopen the period before confirming.'
      :blockedByCategoryReview
        ?'Could not clear review flags because these transactions still require category review. Assign categories first or apply the bulk review database migration.'
        :'Could not mark the selected transactions reviewed. Check permissions and retry.';
    return {ok:false,updatedCount:0,failedCount,skippedCount:0,error:errMsg,message:errMsg};
  }

  const message=failedCount>0
    ?blockedByCategoryReview
      ?`${updatedCount} transaction${updatedCount===1?'':'s'} marked reviewed. ${failedCount} remain under review because category review is still required.`
      :`${updatedCount} transaction${updatedCount===1?'':'s'} marked reviewed. ${failedCount} could not be updated (may be locked or unavailable).`
    :`${updatedCount} transaction${updatedCount===1?'':'s'} marked reviewed.`;

  return {ok:failedCount===0,updatedCount,failedCount,skippedCount:0,message};
}

/**
 * Bulk assign a category to selected or matching transactions.
 * Only modifies category fields; never touches financial amounts or bank narration.
 */
export async function bulkApplyCategoryAction(input:{
  ids?:string[];
  scope:'selected'|'all_matching';
  categoryId:string;
  filters?:BulkTransactionFilters;
  caWorkspaceId?:string|null;
}):Promise<BulkActionResult>{
  const supabase=await createClient();
  const ctx=await resolveWorkspaceContext(supabase,input.caWorkspaceId);
  if('error' in ctx){
    const errMsg=ctx.error||'Sign in required.';
    return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:errMsg,message:errMsg};
  }

  if(!input.categoryId||!UUID_RE.test(input.categoryId)){
    return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:'Choose a valid category.',message:'Choose a valid category.'};
  }

  const {data:category,error:categoryError}=await supabase
    .from('categories')
    .select('id,workspace_id')
    .eq('id',input.categoryId)
    .or(`workspace_id.is.null,workspace_id.eq.${ctx.workspaceId}`)
    .maybeSingle();
  if(categoryError||!category){
    const msg='Selected category is not available in this workspace.';
    return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:msg,message:msg};
  }

  let targetIds:string[]=[];
  if(input.scope==='all_matching'){
    if(!ctx.isPersonal){
      const msg='Bulk categorization across all matching rows is currently available in personal ledgers.';
      return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:msg,message:msg};
    }
    const fetched=await fetchMatchingIds(supabase,ctx.workspaceId,input.filters||{},false);
    if(fetched.error){
      return {ok:false,updatedCount:0,failedCount:0,skippedCount:0,error:fetched.error,message:fetched.error};
    }
    targetIds=fetched.ids;
  }else{
    const raw=Array.isArray(input.ids)?input.ids:[];
    targetIds=Array.from(new Set(raw.filter(id=>typeof id==='string'&&UUID_RE.test(id))));
  }

  if(!targetIds.length){
    return {ok:true,updatedCount:0,failedCount:0,skippedCount:0,message:'No matching transactions to categorize.'};
  }

  let updatedCount=0;
  let failedCount=0;
  let bulkRpcAvailable=true;

  for(const chunk of chunkArray(targetIds,CHUNK_SIZE)){
    if(bulkRpcAvailable){
      const bulkRpc=await supabase.rpc('bulk_apply_transaction_category',{
        p_workspace_id:ctx.workspaceId,
        p_transaction_ids:chunk,
        p_category_id:input.categoryId,
      });
      if(!bulkRpc.error&&bulkRpc.data&&typeof bulkRpc.data==='object'){
        const payload=bulkRpc.data as {updated_count?:number;failed_count?:number};
        updatedCount+=Number(payload.updated_count||0);
        failedCount+=Number(payload.failed_count||0);
        continue;
      }
      if(isMissingRpcError(bulkRpc.error)){
        bulkRpcAvailable=false;
      }
    }

    const {data,error}=await supabase
      .from('transactions')
      .update({
        category_id:input.categoryId,
        category_source:'manual',
        category_confidence:1,
        category_review_required:false,
        category_rationale:'Confirmed manually in bulk from the transaction ledger',
      })
      .eq('workspace_id',ctx.workspaceId)
      .in('id',chunk)
      .select('id');

    if(!error){
      const chunkUpdated=Array.isArray(data)?data.length:0;
      updatedCount+=chunkUpdated;
      failedCount+=Math.max(chunk.length-chunkUpdated,0);
      continue;
    }

    await runWithConcurrency(chunk,FALLBACK_CONCURRENCY,async id=>{
      const rpc=await supabase.rpc('update_transaction_review',{
        p_transaction_id:id,
        p_patch:{category_id:input.categoryId},
      });
      if(!rpc.error)updatedCount+=1;
      else failedCount+=1;
    });
  }

  await recordAudit(supabase,{
    workspaceId:ctx.workspaceId,
    action:'transactions_bulk_categorized',
    entityType:'transaction',
    entityId:targetIds[0]||null,
    metadata:{scope:input.scope,categoryId:input.categoryId,requested:targetIds.length,updated:updatedCount,failed:failedCount},
  });

  revalidatePath('/transactions');
  revalidatePath('/dashboard');

  if(updatedCount===0&&failedCount>0){
    const errMsg='Could not apply the category. Some rows may be locked.';
    return {ok:false,updatedCount:0,failedCount,skippedCount:0,error:errMsg,message:errMsg};
  }

  const message=failedCount>0
    ?`${updatedCount} transaction${updatedCount===1?'':'s'} categorized. ${failedCount} could not be updated.`
    :`${updatedCount} transaction${updatedCount===1?'':'s'} categorized.`;

  return {ok:failedCount===0,updatedCount,failedCount,skippedCount:0,message};
}
