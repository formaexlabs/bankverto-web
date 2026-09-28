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
