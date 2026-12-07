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
  const summary=[...new Set(exportable.map(v=>v.type))].map(type=>{
    const selected=exportable.filter(v=>v.type===type);
    const sum=(debit:boolean)=>selected.flatMap(v=>v.entries).filter(e=>e.debit===debit).reduce((total,e)=>{
      const [whole,frac='']=e.amount.replace(/^-/, '').split('.');
      return total+BigInt(whole)*BigInt(10000)+BigInt(frac.padEnd(4,'0'));
    },BigInt(0));
    const exact=(n:bigint)=>String(n/BigInt(10000))+'.'+String(n%BigInt(10000)).padStart(4,'0');
    return [type,selected.length,exact(sum(true)),exact(sum(false))];
  });
  return transactionWorkbook(headers,rows,[{name:'Reconciliation Summary',headers:['Voucher Type Name','Voucher count','Debit','Credit'],rows:summary}]);
}
