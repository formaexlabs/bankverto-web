/** Display canonical decimal strings without a lossy Number conversion. */
export function formatDecimal(value: string | number): string {
  const text=String(value);
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if(!match)return text;
  return match[1]+match[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')+(match[3]!==undefined?'.'+match[3]:'');
}

/** Indian grouping uses the last three digits, then pairs, without float conversion. */
export function formatIndianDecimal(value:string|number):string {
  const text=String(value);
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if(!match)return text;
  const whole=match[2],tail=whole.slice(-3),head=whole.slice(0,-3);
  const grouped=head?head.replace(/\B(?=(\d{2})+(?!\d))/g,',')+','+tail:tail;
  return match[1]+grouped+(match[3]!==undefined?'.'+match[3]:'');
}

/** Stable ledger display for numeric RPC rows and decimal-string document rows.
 * Remove only insignificant zeroes; preserve every non-zero fractional digit.
 * Exports and calculations keep their original canonical values.
 */
export function formatTransactionDecimal(value:string|number,currency?:string):string {
  const text=String(value);
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if(!match)return formatDecimal(value);
  const fraction=(match[3]||'').replace(/0+$/,'').padEnd(2,'0');
  return (currency?.toUpperCase()==='INR'?formatIndianDecimal:formatDecimal)(match[1]+match[2]+'.'+fraction);
}

/** Preserve canonical decimal precision while making the currency explicit. */
export function formatCurrencyDecimal(value:string|number,currency:string):string {
  const code=(currency||"XXX").toUpperCase();
  const amount=code==="INR"?formatIndianDecimal(value):formatDecimal(value);
  return code==="XXX"?amount+" (currency unknown)":code+" "+amount;
}

/** Compact display formatting only; calculations continue to use canonical decimal strings. */
export function formatCurrencyDisplay(value:string|number,currency:string):string {
  const code=(currency||"XXX").toUpperCase();
  const numeric=Number(value);
  if(code==="XXX"||!Number.isFinite(numeric))return formatCurrencyDecimal(value,code);
  try{
    return new Intl.NumberFormat(code==='INR'?'en-IN':'en-US',{
      style:'currency',
      currency:code,
      currencyDisplay:'code',
    }).format(numeric).replace(/\s+/g,' ');
  }catch{
    return formatCurrencyDecimal(value,code);
  }
}

/** Add canonical decimal strings without IEEE-754 conversion. */
export function sumDecimals(values:Array<string|number>):string {
  const parsed=values.map(value=>{
    const text=String(value);
    const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
    if(!match)throw new Error("invalid_decimal");
    return {negative:match[1]==="-",whole:match[2].replace(/^0+(?=\d)/,""),fraction:match[3]||""};
  });
  const scale=Math.max(0,...parsed.map(item=>item.fraction.length));
  const normalize=(item:(typeof parsed)[number])=>(item.whole+(item.fraction+"0".repeat(scale)).slice(0,scale)).replace(/^0+(?=\d)/,"");
  const compare=(a:string,b:string)=>a.length!==b.length?a.length-b.length:a.localeCompare(b);
  const add=(a:string,b:string)=>{
    let carry=0,out="";
    for(let i=0;i<Math.max(a.length,b.length);i++){
      const n=(Number(a[a.length-1-i]||0)+Number(b[b.length-1-i]||0)+carry);
      out=String(n%10)+out;carry=Math.floor(n/10);
    }
    return (carry?String(carry):"")+out;
  };
  const subtract=(a:string,b:string)=>{
    let borrow=0,out="";
    for(let i=0;i<a.length;i++){
      let n=Number(a[a.length-1-i])-Number(b[b.length-1-i]||0)-borrow;
      if(n<0){n+=10;borrow=1}else borrow=0;
      out=String(n)+out;
    }
    return out.replace(/^0+(?=\d)/,"");
  };
  let negative=false,total="0";
  for(const item of parsed){
    const value=normalize(item);
    if(value==="0")continue;
    if(negative===item.negative){total=add(total,value);continue;}
    const order=compare(total,value);
    if(order===0){total="0";negative=false;}
    else if(order>0)total=subtract(total,value);
    else{total=subtract(value,total);negative=item.negative;}
  }
  total=total.padStart(scale+1,"0");
  if(scale===0)return (negative&&total!=="0"?"-":"")+total;
  const whole=total.slice(0,-scale)||"0";
  const fraction=total.slice(-scale).replace(/0+$/,"");
  return (negative&&total!=="0"?"-":"")+whole+(fraction?"."+fraction:"");
}

/** Compare source amounts exactly, including values beyond binary-float precision. */
export function equalDecimals(left:string|number,right:string|number):boolean {
  return sumDecimals([left])===sumDecimals([right]);
}
