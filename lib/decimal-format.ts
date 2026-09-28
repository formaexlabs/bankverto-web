/** Display canonical decimal strings without a lossy Number conversion. */
export function formatDecimal(value: string | number): string {
  const text=String(value);
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if(!match)return text;
  return match[1]+match[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')+(match[3]!==undefined?'.'+match[3]:'');
}

/** Preserve canonical decimal precision while making the currency explicit. */
export function formatCurrencyDecimal(value:string|number,currency:string):string {
  const code=(currency||"XXX").toUpperCase();
  const amount=formatDecimal(value);
  return code==="XXX"?amount+" (currency unknown)":code+" "+amount;
}

/** Add canonical decimal strings without IEEE-754 conversion. */
export function sumDecimals(values:Array<string|number>):string {
  const parsed=values.map(value=>{
    const text=String(value);
    const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
    if(!match)throw new Error("invalid_decimal");
    return {negative:match[1]==="-",whole:match[2],fraction:match[3]||""};
  });
  const scale=Math.max(0,...parsed.map(item=>item.fraction.length));
  let total=0n;
  for(const item of parsed){
    const digits=BigInt(item.whole+(item.fraction+"0".repeat(scale)).slice(0,scale));
    total+=item.negative?-digits:digits;
  }
  const negative=total<0n;let digits=(negative?-total:total).toString().padStart(scale+1,"0");
  if(scale===0)return (negative?"-":"")+digits;
  const whole=digits.slice(0,-scale)||"0";
  const fraction=digits.slice(-scale).replace(/0+$/,"");
  return (negative?"-":"")+whole+(fraction?"."+fraction:"");
}
