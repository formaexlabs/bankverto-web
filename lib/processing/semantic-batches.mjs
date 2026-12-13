// No narration, transaction values or identifiers are emitted in diagnostics.
export async function runSemanticBatches({signal,consent,claim,classify,save,diagnostic=()=>{},maxBatches=6,mayClaim=()=>true}){
  for(let i=0;i<maxBatches;i++){
    if(signal.aborted||!mayClaim())return 'continue';
    if(!await consent())return 'consent_required';
    if(signal.aborted||!mayClaim())return 'continue';
    const payload=await claim();
    if(!payload)return 'complete';
    if(!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>60||
       !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.batch_id??'')||!/^[a-f0-9]{64}$/.test(payload.source_sha256??'')||
       payload.rows.some(row=>!Number.isInteger(row.statement_sequence)||row.statement_sequence<1||row.statement_sequence>10000||
         !['credit','debit'].includes(row.direction)||typeof row.narration!=='string'||(row.possible_adjustment!==undefined&&typeof row.possible_adjustment!=='boolean'))||
       new Set(payload.rows.map(row=>row.statement_sequence)).size!==payload.rows.length)
      throw Error('semantic_claim_invalid');
    // Claim committed before inference. Never automatically replay a claimed batch:
    // a timeout can mean the provider already charged for the request.
    try{
      if(signal.aborted||!await consent()||signal.aborted)return 'interrupted';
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
      // Consent and the execution budget can change while inference is in flight.
      // Leave the durable claim unresolved rather than saving or replaying it.
      if(signal.aborted||!await consent()||signal.aborted)return 'interrupted';
      const mapped=proposals.filter(p=>Number.isInteger(p.index)&&payload.rows[p.index]).map(p=>({
        sequence:payload.rows[p.index].statement_sequence,category:p.category,category_slug:p.categorySlug??null,title:p.title,counterparty:p.counterparty??null,evidence:p.evidence,
        kind:p.kind,is_p2p:p.isP2p,confidence:p.confidence,review_reason:p.reviewReason,...(p.model?{model:p.model}:{}),
        ...(p.transactionIntent?{transaction_intent:p.transactionIntent}:{}),
        ...(p.paymentRail?{payment_rail:p.paymentRail}:{}),
        ...(p.purposeContext?{purpose_context:p.purposeContext}:{}),
        ...(p.personal?.cashflowType?{personal_cashflow_type:p.personal.cashflowType}:{}),
        ...(p.personal?.subcategory?{personal_subcategory:p.personal.subcategory}:{}),
        ...(typeof p.personal?.isSubscription==='boolean'?{personal_is_subscription:p.personal.isSubscription}:{}),
        ...(p.ca?.voucherType?{ca_voucher_type:p.ca.voucherType}:{}),
        ...(p.ca?.tallyPrimaryGroup?{ca_tally_primary_group:p.ca.tallyPrimaryGroup}:{}),
        ...(p.ca?.suggestedLedger?{ca_suggested_ledger:p.ca.suggestedLedger}:{}),
        ...(Array.isArray(p.ca?.complianceTags)&&p.ca.complianceTags.length?{ca_compliance_tags:p.ca.complianceTags}:{}),
      }));
      const saved=await save(payload,mapped);
      diagnostic({stage:'semantic',requested:payload.rows.length,proposed:mapped.length,saved});
    }catch{
      diagnostic({stage:'semantic',outcome:'claimed_batch_interrupted'});
      return 'interrupted';
    }
  }
  return 'continue';
}
