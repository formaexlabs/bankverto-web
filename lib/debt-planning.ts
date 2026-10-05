/** Scenario estimates use exact minor units; they never alter statement balances. */
export function debtProjection(balance:string,annualRate:string,payment:string){
  const minor=(text:string)=>{const match=/^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(text);if(!match)throw Error('Enter an amount with up to two decimal places.');return BigInt(match[1])*BigInt(100)+BigInt((match[2]||'').padEnd(2,'0'));};
  const rate=/^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(annualRate);
  if(!rate)throw Error('Enter an annual interest rate between 0 and 100.');
  const basis=BigInt(rate[1])*BigInt(10000)+BigInt((rate[2]||'').padEnd(4,'0'));
  if(basis>BigInt(1000000))throw Error('Enter an annual interest rate between 0 and 100.');
  let remaining=minor(balance),interest=BigInt(0),months=0;
  const instalment=minor(payment),divisor=BigInt(12000000);
  if(instalment<=BigInt(0))throw Error('Enter a positive monthly payment.');
  while(remaining>BigInt(0)&&months<1200){
    const charge=(remaining*basis+divisor/BigInt(2))/divisor;
    if(instalment<=charge)return {months:null,interest:null,reason:'The payment does not cover the estimated monthly interest.'};
    interest+=charge;remaining=remaining+charge>instalment?remaining+charge-instalment:BigInt(0);months++;
  }
  if(remaining>BigInt(0))return {months:null,interest:null,reason:'The estimated payoff is more than 100 years away.'};
  const decimal=(n:bigint)=>String(n/BigInt(100))+'.'+String(n%BigInt(100)).padStart(2,'0');
  return {months,interest:decimal(interest),reason:null};
}
