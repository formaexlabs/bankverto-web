// Transport/checkpoint completeness only. Never validate or infer bank-statement money here.
export function assertPagePlan(pageCount,chunks,completed=false) {
  if (!Number.isSafeInteger(pageCount) || pageCount<1 || pageCount>1000 ||
      !Array.isArray(chunks) || chunks.length!==pageCount) throw Error('page_checkpoint_incomplete');
  const seen=new Set();
  for(const [index,chunk] of chunks.entries()){
    if(!chunk || chunk.chunk_index!==index || chunk.page_start!==index+1 ||
       chunk.page_end!==index+1 || !chunk.id || seen.has(chunk.id) ||
       (completed && (chunk.status!=='completed'||!chunk.checkpoint))) throw Error('page_checkpoint_incomplete');
    seen.add(chunk.id);
  }
}

export function assertPageCoverage(pageCount,pages,rows) {
  if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>1000||
     pages.length!==pageCount) throw Error('page_checkpoint_incomplete');
  let offset=0;
  for(const [index,page] of pages.entries()){
    if(page.number!==index+1||page.count!==pageCount||
       !Number.isSafeInteger(page.rowCount)||page.rowCount<0||
       (page.rowCount===0&&page.coverage!=='no_transactions')) throw Error('page_checkpoint_incomplete');
    for(let r=1;r<=page.rowCount;r++){
      const row=rows[offset++];
      if(!row||row.page!==page.number||row.pageRow!==r) throw Error('page_checkpoint_incomplete');
    }
  }
  if(offset!==rows.length)throw Error('page_checkpoint_incomplete');
}

// Statement balance labels are optional source evidence, not a test of the
// transactions. Never perform arithmetic, infer missing endpoints, or use
// running balances/transaction amounts to choose a model-extracted label.
// Compare normalized DECIMAL STRINGS only, so 0.00 and 0 have identical meaning.
export function balanceLabelKey(value){
  if(typeof value!=='string'||!/^[-]?[0-9]{1,16}(?:\.[0-9]{1,4})?$/.test(value))return null;
  const [whole,fraction='']=value.replace(/^-/,'').split('.');
  const integer=whole.replace(/^0+(?=\d)/,'');
  const decimal=fraction.replace(/0+$/,'');
  const negative=value.startsWith('-')&&(integer!=='0'||decimal!=='');
  return (negative?'-':'')+integer+(decimal?'.'+decimal:'');
}
function modelLabel(values){
  const entries=values.filter(value=>balanceLabelKey(value)!==null);
  if(!entries.length)return {value:null,check:'unavailable'};
  if(entries.some(value=>balanceLabelKey(value)!==balanceLabelKey(entries[0])))return {value:null,check:'ambiguous'};
  return {value:entries[0],check:'unverifiable'};
}
// The vision prompt asks the model to distinguish a period-opening B/F from
// an intermediate page carry. Trust that designation as source evidence;
// no row order or mathematical reconciliation is required for persistence.
export function collectModelStatementLabels(openings=[],closings=[],broughtForward=[]){
  const opening=modelLabel([...openings,...broughtForward]);
  const closing=modelLabel(closings);
  return {
    opening_balance:opening.value,
    closing_balance:closing.value,
    opening_balance_source:opening.value!==null?'statement_label_model':null,
    closing_balance_source:closing.value!==null?'statement_label_model':null,
    opening_balance_check:opening.check,
    closing_balance_check:closing.check,
    net_change_check:'unavailable',
  };
}
