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


// A page B/F may be the statement opening only if the oldest transaction
// page supports it. Rule out incompatible orders before combining evidence.
export function resolveBroughtForwardOpening(rows,closing,currency,broughtForward=[]){
  if(!rows.length||!currency||currency==='XXX'||rows.some(row=>row.currency&&row.currency!==currency))return null;
  const close=closing===null?null:scaled(closing);
  const candidates=[];
  for(const sequence of [rows,[...rows].reverse()]){
    if(sequence.some((row,i)=>i>0&&sequence[i-1].date>row.date))continue;
    let delta=0n,implied=null,valid=true;
    for(const row of sequence){
      const amount=scaled(row.amount);
      if(amount<0n||!['credit','debit'].includes(row.direction))throw Error('invalid_statement_balance');
      delta+=row.direction==='credit'?amount:-amount;
      if(row.balance===null)continue;
      const value=scaled(row.balance)-delta;
      if(implied!==null&&value!==implied){valid=false;break;}
      implied=value;
    }
    if(!valid||close!==null&&implied!==null&&implied+delta!==close)continue;
    const labels=broughtForward.filter(label=>label.page===sequence[0].page).map(label=>scaled(label.value));
    const bf=labels.length&&labels.every(value=>value===labels[0])?labels[0]:null;
    if(bf!==null&&(implied!==null&&bf!==implied||close!==null&&bf+delta!==close))continue;
    candidates.push({bf,implied:implied??(close===null?null:close-delta)});
  }
  const eligible=candidates.filter(c=>c.bf!==null);
  if(!eligible.length||!eligible.every(c=>c.bf===eligible[0].bf))return null;
  const value=eligible[0].bf;
  // If a second equally plausible order lacks a B/F, accept only when its
  // independent anchors still support that same opening.
  if(candidates.some(c=>c.bf===null&&c.implied!==value))return null;
  const abs=value<0n?-value:value;
  return (value<0n?'-':'')+(abs/10000n)+'.'+(abs%10000n).toString().padStart(4,'0');
}

// Reconcile source labels against every recorded running balance, not an
// 85%-matching sample. A calculation is advisory: it cannot prove OCR coverage
// or silently replace a conflicting printed endpoint.
export function reconcileStatementEndpoints(rows,opening,closing,currency) {
  const empty={openingCheck:opening===null?'unavailable':'unverifiable',closingCheck:closing===null?'unavailable':'unverifiable',netChangeCheck:'unavailable'};
  if(!rows.length||!currency||currency==='XXX'||rows.some(row=>row.currency&&row.currency!==currency))return empty;
  const total=rows.reduce((sum,row)=>{
    const amount=scaled(row.amount);
    if(amount<0n||!['credit','debit'].includes(row.direction))throw Error('invalid_statement_balance');
    return sum+(row.direction==='credit'?amount:-amount);
  },0n);
  const open=opening===null?null:scaled(opening),close=closing===null?null:scaled(closing);
  const netChangeCheck=open!==null&&close!==null?(open+total===close?'matched':'mismatch'):'unavailable';
  const anchors=rows.filter(row=>row.balance!==null).length;
  if(!anchors)return {...empty,netChangeCheck,
    openingCheck:open!==null&&close!==null?netChangeCheck:empty.openingCheck,
    closingCheck:open!==null&&close!==null?netChangeCheck:empty.closingCheck};
  function evaluate(sequence){
    let delta=0n,implied=null,previous=null,matching=true;
    for(const row of sequence){
      if(previous!==null&&row.date<previous)return null;
      previous=row.date;
      delta+=row.direction==='credit'?scaled(row.amount):-scaled(row.amount);
      if(row.balance===null)continue;
      const candidate=scaled(row.balance)-delta;
      if(implied!==null&&candidate!==implied){matching=false;break;}
      implied=candidate;
    }
    return matching&&implied!==null?{opening:implied,closing:implied+total}:null;
  }
  const candidates=[evaluate(rows),evaluate([...rows].reverse())].filter(Boolean);
  const viable=candidates.filter(c=>(open===null||c.opening===open)&&(close===null||c.closing===close));
  if(!viable.length)return {...empty,netChangeCheck,
    openingCheck:open!==null?'mismatch':'unavailable',closingCheck:close!==null?'mismatch':'unavailable'};
  const unique=viable.every(c=>c.opening===viable[0].opening&&c.closing===viable[0].closing);
  // One running anchor can cross-check an explicitly printed endpoint, but
  // don't claim an independently verified complete chain from a single row.
  const compatible=unique&&anchors>1;
  return {...empty,netChangeCheck,
    openingCheck:open!==null&&(compatible||netChangeCheck==='matched')?'matched':empty.openingCheck,
    closingCheck:close!==null&&(compatible||netChangeCheck==='matched')?'matched':empty.closingCheck};
}
