import {transactionWorkbook} from './workbook';
import type {Voucher} from '../accounting';

export function tallyWorkbook(vouchers:(Voucher & {isContraSecondary?:boolean})[]){
  const exportable=vouchers.filter(v=>!v.isContraSecondary);
  const headers=['Voucher Date','Voucher Type Name','Voucher Number','Ledger Name','Ledger Amount','Ledger Amount Dr/Cr','Narration','Instrument No','Instrument Date','Bill Reference','Bill Type','Bill Amount'];
  const rows=exportable.flatMap(v=>v.entries.flatMap((entry,index)=>(entry.billAllocations?.length?entry.billAllocations:[{invoiceNumber:index===0?v.invoiceNumber??'':'',amount:entry.amount}]).map((bill,billIndex)=>[
    v.date,v.type,'bv-'+v.id,entry.ledger,bill.amount.replace(/^-/,''),
    entry.debit?'Dr':'Cr',index===0&&billIndex===0?v.narration:'',
    index===v.entries.length-1?v.bankReference??'':'',index===v.entries.length-1?v.date:'',bill.invoiceNumber,bill.invoiceNumber?'Agst Ref':'',bill.invoiceNumber?bill.amount.replace(/^-/, ''):'',
  ])));
  const byType=new Map<Voucher['type'],{count:number;debit:bigint;credit:bigint}>();
  for(const v of exportable){
    let bucket=byType.get(v.type);
    if(!bucket){bucket={count:0,debit:BigInt(0),credit:BigInt(0)};byType.set(v.type,bucket);}
    bucket.count++;
    for(const e of v.entries){
      const cleaned=e.amount.startsWith('-')?e.amount.slice(1):e.amount;
      const dot=cleaned.indexOf('.');
      const whole=dot===-1?cleaned:cleaned.slice(0,dot);
      const frac=dot===-1?'':cleaned.slice(dot+1);
      const minor=BigInt(whole)*BigInt(10000)+BigInt(frac.padEnd(4,'0'));
      if(e.debit)bucket.debit+=minor;
      else bucket.credit+=minor;
    }
  }
  const exact=(n:bigint)=>String(n/BigInt(10000))+'.'+String(n%BigInt(10000)).padStart(4,'0');
  const summary=[...byType.entries()].map(([type,b])=>[type,b.count,exact(b.debit),exact(b.credit)]);
  return transactionWorkbook(headers,rows,[{name:'Reconciliation Summary',headers:['Voucher Type Name','Voucher count','Debit','Credit'],rows:summary}]);
}
