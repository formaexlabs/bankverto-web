const ALLOWED_INTENTS = new Set([
  'purchase','transfer_in','transfer_out','salary','refund','emi',
  'subscription','cash','fee','tax','investment','other',
]);
const SAFE_ERROR_CODE = /^[a-z0-9_:-]{1,64}$/i;

/** Map model-facing intent labels (e.g. "Merchant Purchase") to the DB CHECK enum. */
export function normalizeTransactionIntent(raw, direction){
  if(typeof raw!=='string')return null;
  const s=raw.trim().toLowerCase();
  if(!s)return null;
  if(ALLOWED_INTENTS.has(s))return s;
  if(s.includes('salary')||s.includes('payroll'))return 'salary';
  if(s.includes('refund')||s.includes('reversal')||s.includes('chargeback'))return 'refund';
  if(s.includes('subscription')||s.includes('recurring'))return 'subscription';
  if(s.includes('emi')||s.includes('mandate')||s.includes('loan'))return 'emi';
  if(s.includes('tax')||s.includes('statutory')||s.includes('govt'))return 'tax';
  if(s.includes('fee')||s.includes('interest')||s.includes('charge'))return 'fee';
  if(s.includes('atm')||s.includes('cash'))return 'cash';
  if(s.includes('invest')||s.includes('brokerage')||s.includes('sip'))return 'investment';
  if(s.includes('merchant')||s.includes('purchase')||s.includes('forex')||s.includes('international'))return 'purchase';
  if(s.includes('transfer')||s.includes('cheque')||s.includes('credit card'))return direction==='credit'?'transfer_in':'transfer_out';
  return 'other';
}

function safeErrorCode(err, fallback){
  const code=err && typeof err==='object' && 'code' in err && typeof err.code==='string' ? err.code
    : err instanceof Error ? err.message : '';
  return SAFE_ERROR_CODE.test(code) ? code : fallback;
}

function validateClaimedPayload(payload){
  if(!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>60||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.batch_id??'')||!/^[a-f0-9]{64}$/.test(payload.source_sha256??'')||
     payload.rows.some(row=>!Number.isInteger(row.statement_sequence)||row.statement_sequence<1||row.statement_sequence>10000||
       !['credit','debit'].includes(row.direction)||typeof row.narration!=='string'||(row.possible_adjustment!==undefined&&typeof row.possible_adjustment!=='boolean'))||
     new Set(payload.rows.map(row=>row.statement_sequence)).size!==payload.rows.length)
    throw Error('semantic_claim_invalid');
}

function mapProposals(payload,proposals){
  return proposals.filter(p=>Number.isInteger(p.index)&&payload.rows[p.index]).map(p=>{
    const sourceRow=payload.rows[p.index];
    const normalizedIntent=normalizeTransactionIntent(p.transactionIntent,sourceRow.direction);
    return {
      sequence:sourceRow.statement_sequence,category:p.category,category_slug:p.categorySlug??null,title:p.title,counterparty:p.counterparty??null,evidence:p.evidence,
      kind:p.kind,is_p2p:p.isP2p,confidence:p.confidence,review_reason:p.reviewReason,...(p.model?{model:p.model}:{}),
      ...(normalizedIntent?{transaction_intent:normalizedIntent}:{}),
      ...(p.paymentRail?{payment_rail:p.paymentRail}:{}),
      ...(p.purposeContext?{purpose_context:p.purposeContext}:{}),
      ...(p.personal?.cashflowType?{personal_cashflow_type:p.personal.cashflowType}:{}),
      ...(p.personal?.subcategory?{personal_subcategory:p.personal.subcategory}:{}),
      ...(typeof p.personal?.isSubscription==='boolean'?{personal_is_subscription:p.personal.isSubscription}:{}),
      ...(p.ca?.voucherType?{ca_voucher_type:p.ca.voucherType}:{}),
      ...(p.ca?.tallyPrimaryGroup?{ca_tally_primary_group:p.ca.tallyPrimaryGroup}:{}),
      ...(p.ca?.suggestedLedger?{ca_suggested_ledger:p.ca.suggestedLedger}:{}),
      ...(Array.isArray(p.ca?.complianceTags)&&p.ca.complianceTags.length?{ca_compliance_tags:p.ca.complianceTags}:{}),
    };
  });
}

function emitInterruptedDiagnostic(diagnostic,err,subStage,startedAt,batchSize){
  const resolvedStage=err&&typeof err==='object'&&'subStage' in err&&['provider','parse','save'].includes(err.subStage)
    ? err.subStage : subStage;
  const errorCode=safeErrorCode(err, resolvedStage==='save'?'semantic_save_failed':'unknown_error');
  const httpStatus=err&&typeof err==='object'&&'httpStatus' in err&&Number.isInteger(err.httpStatus)?err.httpStatus:null;
  const model=err&&typeof err==='object'&&'model' in err&&typeof err.model==='string'?err.model.slice(0,128):null;
  const rawCause=err&&typeof err==='object'&&'cause' in err&&typeof err.cause==='string'?err.cause:null;
  const errType=err instanceof Error&&typeof err.name==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(err.name)?`err_type:${err.name}`:null;
  const errorDetail=rawCause&&/^[a-z0-9_.:/=-]{1,120}$/i.test(rawCause)?rawCause:(errorCode==='unknown_error'?errType:null);
  diagnostic({
    stage:'semantic',
    outcome:'claimed_batch_interrupted',
    subStage:resolvedStage,
    errorCode,
    httpStatus,
    model,
    ...(errorDetail?{errorDetail}:{}),
    latencyMs:Date.now()-startedAt,
    batchSize,
  });
}

// No narration, transaction values or identifiers are emitted in diagnostics.
export async function runSemanticBatches({signal,consent,claim,classify,save,diagnostic=()=>{},maxBatches=6,maxConcurrency=1,mayClaim=()=>true}){
  const concurrency=Math.max(1,Math.min(3,Number.isInteger(maxConcurrency)?maxConcurrency:1));
  let claimedTotal=0;
  let sharedAbort=false;
  while(claimedTotal<maxBatches){
    if(sharedAbort||signal.aborted||!mayClaim())return sharedAbort?'interrupted':'continue';
    if(!await consent())return 'consent_required';
    if(sharedAbort||signal.aborted||!mayClaim())return sharedAbort?'interrupted':'continue';

    const waveLimit=Math.min(concurrency,maxBatches-claimedTotal);
    const wave=[];
    for(let w=0;w<waveLimit;w++){
      if(w>0&&(sharedAbort||signal.aborted||!mayClaim()))break;
      if(w>0&&!await consent())break;
      const payload=await claim();
      if(!payload){
        if(wave.length===0)return 'complete';
        break;
      }
      validateClaimedPayload(payload);
      claimedTotal++;
      wave.push({payload,startedAt:Date.now()});
    }

    // Claim committed before inference. Never automatically replay a claimed batch:
    // a timeout can mean the provider already charged for the request.
    if(signal.aborted||!await consent()||signal.aborted)return 'interrupted';

    const outcomes=await Promise.allSettled(wave.map(async({payload})=>{
      const proposals=await classify(payload.rows.map(row=>({
        direction:row.direction,
        rawNarration:row.narration,
        amount:row.amount??null,
        currency:row.currency??null,
        workspaceType:payload.workspace_type??'personal',
        ...(row.isolated_counterparty?{isolatedCounterparty:row.isolated_counterparty}:{}),
        ...(row.payment_rail?{paymentRail:row.payment_rail}:{}),
        ...(row.recurrence_signal?{recurrenceSignal:row.recurrence_signal}:{}),
        ...(row.possible_adjustment===true?{possibleAdjustment:true}:{}),
      })));
      return proposals;
    }));

    // Consent and the execution budget can change while inference is in flight.
    // Leave unresolved claims open rather than saving or replaying them.
    if(signal.aborted||!await consent()||signal.aborted)return 'interrupted';

    for(let i=0;i<wave.length;i++){
      const {payload,startedAt}=wave[i];
      const settled=outcomes[i];
      if(settled.status==='rejected'){
        const err=settled.reason;
        const isRateLimit=err&&typeof err==='object'&&(err.message==='provider_rate_limited'||err.httpStatus===429);
        if(isRateLimit)sharedAbort=true;
        emitInterruptedDiagnostic(diagnostic,err,'provider',startedAt,payload.rows.length);
        sharedAbort=true;
        continue;
      }
      let subStage='parse';
      try{
        const mapped=mapProposals(payload,settled.value);
        subStage='save';
        const saved=await save(payload,mapped);
        diagnostic({stage:'semantic',requested:payload.rows.length,proposed:mapped.length,saved,latencyMs:Date.now()-startedAt});
      }catch(err){
        emitInterruptedDiagnostic(diagnostic,err,subStage,startedAt,payload.rows.length);
        sharedAbort=true;
      }
    }
    if(sharedAbort)return 'interrupted';
  }
  return 'continue';
}
