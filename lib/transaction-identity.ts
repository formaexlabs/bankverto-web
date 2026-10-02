export type TransactionIdentity = {
  transaction_label?: string|null;
  transaction_type?: string|null;
  payment_rail?: string|null;
  identity_type?: string|null;
  direction?: string|null;
};

const words:Record<string,string>={
  upi:'UPI',imps:'IMPS',neft:'NEFT',nach:'NACH',card:'Card',atm:'ATM',
  internet_banking:'Online banking',cheque:'Cheque',interest:'Interest',
  bank_adjustment:'Bank adjustment',other:'Other',
  expense:'Expense',income:'Income',transfer:'Transfer',refund:'Refund',fee:'Fee',
  cash_withdrawal:'Cash withdrawal',cash_deposit:'Cheque / cash deposit',payment:'Payment',
};

export function identityRole(value:string|null|undefined){
  return ({counterparty:'Payee / payer',account:'Account or card',location:'ATM location',bank_event:'Bank event',description:'Statement description'} as Record<string,string>)[value||'']||'Statement evidence';
}

export function railLabel(value:string|null|undefined){return words[value||'']||'Rail not identified'}
export function typeLabel(value:string|null|undefined){return words[value||'']||'Needs classification'}
export function directionLabel(value:string|null|undefined){return value==='credit'?'Credit · money in':'Debit · money out'}

export function extractionConfidenceLabel(value:number|string|null|undefined){
  if(value==null)return 'Financial fields not reconciled';
  const score=Math.max(0,Math.min(1,Number(value)));
  if(score>=.99)return 'Amount + balance reconciled';
  if(score>=.9)return 'Structured financial fields';
  return 'Financial fields need review';
}

export function merchantQualityLabel(source:string|null|undefined,incomplete:boolean){
  if(source==='ai_humanized'&&incomplete)return 'AI could not fully resolve bank-truncated name · Review';
  if(source==='ai_humanized')return 'AI-humanized from statement context';
  if(incomplete)return 'Bank-printed name is incomplete · Review';
  if(source==='document_evidence')return 'Completed from statement evidence';
  if(source==='merchant_memory')return 'Confirmed correction';
  if(source==='manual')return 'Manually confirmed';
  return 'Cleaned from statement evidence';
}
