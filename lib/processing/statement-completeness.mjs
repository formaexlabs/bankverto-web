// Pure financial acceptance checks: no OCR, inference, provider calls or rounding.
export function assertPagePlan(pageCount,chunks,completed=false) {
  if (!Number.isSafeInteger(pageCount) || pageCount<1 || pageCount>200 ||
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
  if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>200||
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

function scaled(value){
  const m=typeof value==='string'&&/^(-?)([0-9]{1,16})(?:\.([0-9]{1,4}))?$/.exec(value);
  if(!m)throw Error('invalid_statement_balance');
  const n=BigInt(m[2])*10000n+BigInt((m[3]||'').padEnd(4,'0'));
  return m[1]==='-'?-n:n;
}

// Printed order may be chronological or reverse chronological. A single order
// must satisfy every available balance anchor, including across page boundaries.
// Missing anchors are not fabricated and provide no evidence of completeness.
export function checkRunningBalances(rows,opening,closing) {
  function evaluate(sequence){
    let anchor=opening===null?null:scaled(opening), delta=0n, comparisons=0;
    for(const row of sequence){
      const amount=scaled(row.amount);
      if(amount<0n||!['credit','debit'].includes(row.direction))throw Error('invalid_statement_balance');
      delta+=row.direction==='credit'?amount:-amount;
      if(row.balance!==null){
        const balance=scaled(row.balance);
        if(anchor!==null){
          comparisons++;
          if(anchor+delta!==balance)return {matched:false,comparisons};
        }
        anchor=balance;delta=0n;
      }
    }
    if(closing!==null&&anchor!==null){
      comparisons++;
      if(anchor+delta!==scaled(closing))return {matched:false,comparisons};
    }
    return {matched:true,comparisons};
  }
  const forward=evaluate(rows), reverse=evaluate([...rows].reverse());
  const viable=[forward,reverse].filter(x=>x.matched);
  if(!viable.length)return 'mismatch';
  return viable.some(x=>x.comparisons>0)?'matched':'unavailable';
}

// Complete posted rows, exact four-place arithmetic. A page B/F value is
// eligible as the statement opening only at the oldest transaction page and
// only if the ordered ledger does not contradict it. A lone printed B/F
// remains an unverified source label. Both order candidates
// must agree or the label remains an unverified page-level candidate.
export function resolveStatementBalanceEvidence(rows,opening,closing,broughtForward=[]){
  const total=rows.reduce((sum,row)=>sum+(row.direction==='credit'?scaled(row.amount):-scaled(row.amount)),0n);
  const candidates=[];
  const anchors=rows.filter(row=>row.balance!==null).length;
  for(const reverse of [false,true]){
    const ordered=reverse?[...rows].reverse():rows;
    if(!ordered.length||ordered.some((row,i)=>i>0&&ordered[i-1].date>row.date))continue;
    let delta=0n, implied=null, valid=true;
    for(const row of ordered){
      delta+=row.direction==='credit'?scaled(row.amount):-scaled(row.amount);
      if(row.balance!==null){
        const candidate=scaled(row.balance)-delta;
        if(implied!==null&&implied!==candidate){valid=false;break;}
        implied=candidate;
      }
    }
    if(!valid)continue;
    // Do not accept an intermediate page balance as a period opening.
    const page=ordered[0].page;
    const bf=broughtForward.filter(b=>b.page===page).map(b=>scaled(b.value));
    const bfValue=bf.length&&bf.every(v=>v===bf[0])?bf[0]:null;
    const corroborated=bfValue!==null&&(implied===null||bfValue===implied)&&(closing===null||bfValue+total===scaled(closing));
    candidates.push({implied,bf:corroborated?bfValue:null});
  }
  const consistent=candidates.length>0&&candidates.every(c=>c.implied!==null&&c.implied===candidates[0].implied)?candidates[0].implied:null;
  const bf=candidates.length>0&&candidates.every(c=>c.bf!==null&&c.bf===candidates[0].bf)?candidates[0].bf:null;
  const printable=n=>{const abs=n<0n?-n:n;return (n<0n?'-':'')+(abs/10000n)+'.'+(abs%10000n).toString().padStart(4,'0');};
  const resolvedOpening=opening??(bf!==null?printable(bf):null);
  const net=resolvedOpening!==null&&closing!==null?(scaled(resolvedOpening)+total===scaled(closing)?'matched':'mismatch'):'unavailable';
  const labelCheck=(value,expected)=>{
    if(value===null)return 'unavailable';
    if(net==='mismatch')return 'mismatch';
    if(expected!==null)return scaled(value)===expected?'matched':'mismatch';
    if(anchors>=2&&!candidates.length)return 'mismatch';
    return net==='matched'?'matched':'unverifiable';
  };
  return {opening:resolvedOpening,openingCheck:labelCheck(resolvedOpening,consistent),closingCheck:labelCheck(closing,consistent===null?null:consistent+total),netChangeCheck:net};
}
