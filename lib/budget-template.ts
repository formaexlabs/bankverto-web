export type TemplateLimit = {name:string;categoryId:string|null;monthlyLimit:string;currency:string};
type Summary = {
 currency:string;
 count:number;
 months?:{key:string;count:number;spending:string}[];
 categories:{name:string;amount:string}[];
};
type Category = {id:string;name:string;kind:string};

export function suggestBudgetLimits(summaries:Summary[], categories:Category[], months:string[]):TemplateLimit[] {
 return summaries.flatMap(summary=>{
  if(!/^[A-Z]{3}$/.test(summary.currency)||summary.currency==='XXX')return [];
  if(!months.every(month=>summary.months?.some(item=>item.key===month&&item.count>0)))return [];
  return summary.categories.flatMap(item=>{
   const matches=categories.filter(category=>category.name===item.name&&category.kind==='expense');
   const amount=/^(\d{1,16})(?:\.(\d{1,4}))?$/.exec(item.amount);
   if(matches.length!==1||!amount)return [];
   const units=BigInt(amount[1]+(amount[2]||'').padEnd(4,'0'));
   const divisor=BigInt(months.length)*BigInt(100);
   const cents=(units+divisor/BigInt(2))/divisor;
   if(cents===BigInt(0)||cents>=BigInt('100000000000000000'))return [];
   const monthlyLimit=`${cents/BigInt(100)}.${String(cents%BigInt(100)).padStart(2,'0')}`;
   return [{name:matches[0].name,categoryId:matches[0].id,monthlyLimit,currency:summary.currency}];
  }).slice(0,3);
 }).slice(0,8);
}
