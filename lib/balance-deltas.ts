import {sumDecimals} from './decimal-format';

type EvidenceRow={id:string;document_id?:string;bank_account_id?:string|null;statement_sequence:number|null;transaction_date:string;running_balance:string|number|null;amount:string|number;direction:string;currency:string};
const negative=(value:string|number)=>String(value).startsWith('-')?String(value).slice(1):'-'+String(value);
/** A display-only exact residual, only between consecutive known source rows. */
export function balanceDeltas(rows:EvidenceRow[],documentId?:string):Map<string,string>{
 const groups=new Map<string,EvidenceRow[]>(),result=new Map<string,string>();
 for(const row of rows){const document=row.document_id||documentId;if(!document)continue;const group=groups.get(document)||[];group.push(row);groups.set(document,group)}
 for(const group of groups.values()){
  const positioned=group.filter(row=>Number.isSafeInteger(row.statement_sequence)&&Number(row.statement_sequence)>0).sort((a,b)=>a.statement_sequence!-b.statement_sequence!);
  if(new Set(positioned.map(row=>row.statement_sequence)).size!==positioned.length)continue;
  for(let index=1;index<positioned.length;index++){
   const previous=positioned[index-1],current=positioned[index];
   if(current.statement_sequence!==previous.statement_sequence!+1||previous.running_balance===null||current.running_balance===null||current.currency==='XXX'||previous.currency!==current.currency||!['credit','debit'].includes(current.direction)||!['credit','debit'].includes(previous.direction))continue;
   if([previous.running_balance,current.running_balance,previous.amount,current.amount].some(value=>typeof value!=='string'))continue;
   if(![previous.amount,current.amount].every(value=>/^\d+(?:\.\d+)?$/.test(String(value))&&!/^0+(?:\.0+)?$/.test(String(value))))continue;
   try{
    const ascending=sumDecimals([current.running_balance,negative(previous.running_balance),current.direction==='credit'?negative(current.amount):current.amount]);
    const descending=sumDecimals([previous.running_balance,negative(current.running_balance),previous.direction==='credit'?negative(previous.amount):previous.amount]);
    if(previous.transaction_date<current.transaction_date)result.set(current.id,ascending);
    else if(previous.transaction_date>current.transaction_date)result.set(previous.id,descending);
    else if((ascending==='0')!==(descending==='0'))result.set(current.id,'0');
   }catch{/* Malformed source values must not produce a numeric highlight. */}
  }
 }
 return result;
}
