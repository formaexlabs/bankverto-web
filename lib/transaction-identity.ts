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
  if(value==null)return 'Amounts and balances need checking';
  const score=Math.max(0,Math.min(1,Number(value)));
  if(score>=.99)return 'Amount + balance reconciled';
  if(score>=.9)return 'Amounts read from the statement';
  return 'Amounts need review';
}

export function merchantQualityLabel(source:string|null|undefined,incomplete:boolean){
  if(source==='ai_humanized'&&incomplete)return 'AI kept the original name. Check it if needed.';
  if(source==='ai_humanized')return 'AI suggested name from statement details';
  if(incomplete)return 'Name looks incomplete. Please check it.';
  if(source==='document_evidence')return 'Name completed from statement details';
  if(source==='merchant_memory')return 'Confirmed correction';
  if(source==='manual')return 'Manually confirmed';
  return 'Name from the statement';
}

