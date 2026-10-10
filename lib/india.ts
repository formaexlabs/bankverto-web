export const INDIA_LOCALE='en-IN';
export const INDIA_TIME_ZONE='Asia/Kolkata';

/** Calendar boundaries use India time; canonical transaction dates stay unchanged. */
export function indiaCalendarDate(now=new Date()):string {
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:INDIA_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const value=(type:string)=>parts.find(p=>p.type===type)!.value;
 return `${value('year')}-${value('month')}-${value('day')}`;
}
export function indiaFinancialYearStart(now=new Date()):number {
 const date=indiaCalendarDate(now),year=Number(date.slice(0,4));
 return Number(date.slice(5,7))<4?year-1:year;
}
export function indiaFinancialYearRange(year:number){
 if(!Number.isInteger(year)||year<2000||year>2100)throw new Error('Invalid financial year');
 return {from:`${year}-04-01`,to:`${year+1}-03-31`,label:`FY ${year}–${String(year+1).slice(-2)}`};
}
