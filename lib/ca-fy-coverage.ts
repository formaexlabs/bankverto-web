/** Apr–Mar financial-year coverage for one bank account, computed from statement periods. */
export type StatementPeriod={start:string;end:string}; // ISO dates (YYYY-MM-DD)
export type MonthCoverage={key:string;label:string;state:'covered'|'partial'|'missing'};

const MONTHS=['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'];

/** FY label such as "2026-27" starting 1 April of startYear. */
export const fyLabel=(startYear:number)=>`${startYear}-${String((startYear+1)%100).padStart(2,'0')}`;

export function fyStartYearFor(date:Date){return date.getUTCMonth()>=3?date.getUTCFullYear():date.getUTCFullYear()-1;}

const iso=(y:number,m:number,d:number)=>Date.UTC(y,m,d);
const parse=(s:string)=>{const[y,m,d]=s.split('-').map(Number);return iso(y,m-1,d);};

/** A month is covered when periods jointly span every day, partial when any day is covered. */
export function fyCoverage(startYear:number,periods:StatementPeriod[]):MonthCoverage[]{
  const spans=periods.filter(p=>p.start&&p.end).map(p=>[parse(p.start),parse(p.end)] as const).filter(([a,b])=>a<=b).sort((a,b)=>a[0]-b[0]);
  return MONTHS.map((label,i)=>{
    const month=(3+i)%12,year=startYear+(3+i>=12?1:0);
    const first=iso(year,month,1),last=iso(year,month+1,0);
    let cursor=first,any=false;
    for(const [a,b] of spans){
      if(b<first||a>last)continue;
      any=true;
      if(a<=cursor&&b>=cursor)cursor=Math.max(cursor,b+86400000);
    }
    return {key:`${year}-${String(month+1).padStart(2,'0')}`,label,state:cursor>last?'covered':any?'partial':'missing'};
  });
}

/** Months a CA should chase the client for: missing or partial, up to and including the current month. */
export function monthsToChase(coverage:MonthCoverage[],today:Date){
  const current=`${today.getUTCFullYear()}-${String(today.getUTCMonth()+1).padStart(2,'0')}`;
  return coverage.filter(m=>m.state!=='covered'&&m.key<=current);
}

export function whatsappReminderLink(clientName:string,months:MonthCoverage[],phone?:string){
  const list=months.map(m=>`${m.label} ${m.key.slice(0,4)}`).join(', ');
  const text=`Hello ${clientName}, we are missing your bank statement for ${list}. Please send the PDF when you can.`;
  const digits=(phone||'').replace(/\D/g,'');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
