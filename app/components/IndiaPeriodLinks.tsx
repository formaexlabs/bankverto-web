import Link from 'next/link';
import {indiaFinancialYearStart,indiaFinancialYearRange} from '@/lib/india';
export default function IndiaPeriodLinks({path,currency}:{path:string;currency?:string}){
 const year=indiaFinancialYearStart();
 return <nav className="india-period-links" aria-label="Indian financial years"><span>April–March</span>{[year,year-1].map(y=>{const range=indiaFinancialYearRange(y);return <Link className="btn small" key={y} href={path+'?'+new URLSearchParams({from:range.from,to:range.to,...(currency?{currency}:{})})}>{range.label}</Link>})}</nav>;
}
