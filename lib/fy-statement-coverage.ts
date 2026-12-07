import {sumDecimals} from './decimal-format';
import {indiaFinancialYearStart} from './india';

export type StatementCoverage={id:string;filename:string;accountKey:string|null;bank_account_id?:string|null;currency:string;sha256:string|null;start:string|null;end:string|null;labelled:boolean;opening:string|null;closing:string|null;balanceVerified:boolean};
export function financialYearStart(now=new Date()):number {return indiaFinancialYearStart(now);}
export function coverageReport(statements:StatementCoverage[],year:number){
  const start=`${year}-04-01`,end=`${year+1}-03-31`;
  const relevant=statements.filter(s=>!s.start||!s.end||s.start<=end&&s.end>=start);
  const resolvedKey=(s:StatementCoverage)=>s.bank_account_id||s.accountKey;
  const known=relevant.filter(s=>resolvedKey(s)&&s.start&&s.end&&s.labelled).sort((a,b)=>a.start!.localeCompare(b.start!));
  const duplicates:{first:string;second:string}[]=[],overlaps:{first:string;second:string}[]=[],bridges:{first:string;second:string;matches:boolean|null}[]=[];
  for(let i=0;i<relevant.length;i++)for(let j=i+1;j<relevant.length;j++)if(relevant[i].sha256&&relevant[i].sha256===relevant[j].sha256)duplicates.push({first:relevant[i].id,second:relevant[j].id});
  const groups=new Map<string,StatementCoverage[]>();
  for(const s of known){const key=resolvedKey(s)+'|'+s.currency;groups.set(key,[...(groups.get(key)||[]),s]);}
  const accounts=[...groups.entries()].map(([key,docs])=>{
    const missingMonths:string[]=[];
    for(let offset=0;offset<12;offset++){
      const monthStart=new Date(Date.UTC(year,3+offset,1)).toISOString().slice(0,10);
      const monthEnd=new Date(Date.UTC(year,4+offset,0)).toISOString().slice(0,10);
      // A month is covered only when labelled periods form a continuous union.
      let cursor=monthStart;
      for(const s of docs){if(s.end!<cursor||s.start!>monthEnd)continue;if(s.start!>cursor)break;cursor=new Date(Date.parse(s.end!+'T00:00:00Z')+86400000).toISOString().slice(0,10);if(cursor>monthEnd)break;}
      if(cursor<=monthEnd)missingMonths.push(monthStart.slice(0,7));
    }
    for(let i=1;i<docs.length;i++){
      const a=docs[i-1],b=docs[i];
      for(let j=0;j<i;j++)if(b.start!<=docs[j].end!)overlaps.push({first:docs[j].id,second:b.id});
      const adjacent=Date.parse(b.start!+'T00:00:00Z')-Date.parse(a.end!+'T00:00:00Z')===86400000;
      if(adjacent)bridges.push({first:a.id,second:b.id,matches:a.balanceVerified&&b.balanceVerified&&a.closing!==null&&b.opening!==null?sumDecimals([a.closing])===sumDecimals([b.opening]):null});
    }
    return {key,missingMonths};
  });
  return {start,end,accounts,duplicates,overlaps,bridges,unverified:relevant.filter(s=>!s.accountKey||!s.labelled||!s.start||!s.end).map(s=>s.id),statements:relevant};
}
