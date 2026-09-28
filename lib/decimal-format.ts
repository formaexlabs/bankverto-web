/** Display canonical decimal strings without a lossy Number conversion. */
export function formatDecimal(value: string | number): string {
  const text=String(value);
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if(!match)return text;
  return match[1]+match[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')+(match[3]!==undefined?'.'+match[3]:'');
}
