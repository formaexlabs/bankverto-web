export type TallyLedger={name:string;group?:string|null};

export const BANK_LEDGER_GROUPS = [
 'Bank Accounts',
 'Bank OD A/c',
 'Cash-in-Hand',
] as const;

export const STANDARD_TALLY_GROUPS = [
 'Bank Accounts',
 'Bank OD A/c',
 'Cash-in-Hand',
 'Sundry Debtors',
 'Sundry Creditors',
 'Indirect Expenses',
 'Direct Expenses',
 'Indirect Incomes',
 'Direct Incomes',
 'Sales Accounts',
 'Purchase Accounts',
 'Duties & Taxes',
 'Current Liabilities',
 'Current Assets',
 'Loans (Liability)',
 'Fixed Assets',
 'Suspense A/c',
] as const;

export function isBankOrCashGroup(group: string | null | undefined): boolean {
 const normalized = (group ?? '').trim().toLowerCase();
 return normalized === 'bank accounts' || normalized === 'bank od a/c' || normalized === 'bank occ a/c' || normalized === 'cash-in-hand';
}

export function filterBankLedgers(ledgers: TallyLedger[]): TallyLedger[] {
 const hasAnyGroup = ledgers.some((l) => Boolean(l.group && l.group.trim()));
 if (!hasAnyGroup) return ledgers;
 return ledgers.filter((l) => isBankOrCashGroup(l.group));
}

export function filterCategorizationLedgers(ledgers: TallyLedger[]): TallyLedger[] {
 return ledgers.filter((l) => {
  const normalized = (l.group ?? '').trim().toLowerCase();
  return normalized !== 'bank accounts' && normalized !== 'bank od a/c' && normalized !== 'bank occ a/c';
 });
}

export function validateTallyLedgers(input:unknown):TallyLedger[]{
 if(!Array.isArray(input)||input.length>5000)throw Error('Import no more than 5,000 ledger names.');
 const seen=new Set<string>(),result:TallyLedger[]=[];
 for(const value of input){
  if(!value||typeof value!=='object'||typeof value.name!=='string'||!value.name.trim()||value.name.length>160||/[\u0000-\u001f]/.test(value.name)||value.group!=null&&(typeof value.group!=='string'||value.group.length>160||/[\u0000-\u001f]/.test(value.group)))throw Error('Each ledger needs a valid exact name and optional group.');
  const name=value.name.trim(),key=name.toLocaleLowerCase('en');
  if(seen.has(key))throw Error('Duplicate ledger name: '+name);
  seen.add(key);result.push({name,group:typeof value.group==='string'?value.group.trim()||null:null});
 }
 return result;
}
export async function readTallyLedgerFile(file:File):Promise<TallyLedger[]>{
 if(file.size<1||file.size>5*1024*1024)throw Error('Choose a Tally ledger export under 5 MB.');
 function xml(source:string){
  if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(source))throw Error('XML declarations with external entities are not supported.');
  const parsed=new DOMParser().parseFromString(source,'application/xml');
  if(parsed.querySelector('parsererror'))throw Error('The file contains invalid XML.');
  return parsed;
 }
 if(file.name.toLowerCase().endsWith('.xml')){
  const doc=xml(await file.text());
  const entries=Array.from(doc.getElementsByTagName('LEDGER'));
  if(!entries.length)throw Error('No LEDGER elements found in this Tally master export.');
  return validateTallyLedgers(entries.map(node=>({name:node.getAttribute('NAME')||node.querySelector('NAME')?.textContent||'',group:node.querySelector('PARENT')?.textContent||null})));
 }
 if(!file.name.toLowerCase().endsWith('.xlsx'))throw Error('Choose a Tally master XML or Excel .xlsx file.');
 const {unzipSync,strFromU8}=await import('fflate');
 let size=0;
 const archive=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter(entry){
  if(!/^xl\/(sharedStrings\.xml|worksheets\/sheet1\.xml)$/.test(entry.name))return false;
  size+=entry.originalSize;
  if(size>12*1024*1024)throw Error('The workbook is too large.');
  return true;
 }});
 const sheet=archive['xl/worksheets/sheet1.xml'];
 if(!sheet)throw Error('Use a workbook with the list of ledgers on its first sheet.');
 const shared=archive['xl/sharedStrings.xml']?Array.from(xml(strFromU8(archive['xl/sharedStrings.xml'])).getElementsByTagName('si')).map(x=>Array.from(x.getElementsByTagName('t')).map(t=>t.textContent).join('')):[];
 const rows=Array.from(xml(strFromU8(sheet)).getElementsByTagName('row')).map(row=>Object.fromEntries(Array.from(row.getElementsByTagName('c')).map(c=>{const ref=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]||'',type=c.getAttribute('t'),v=c.getElementsByTagName('v')[0]?.textContent||'';return [ref,type==='s'?shared[Number(v)]||'':type==='inlineStr'?Array.from(c.getElementsByTagName('t')).map(t=>t.textContent).join(''):v]})));
 const headerIndex=rows.slice(0,20).findIndex(row=>Object.values(row).some(x=>['name','ledger name','ledger'].includes(x.trim().toLowerCase())));
 if(headerIndex<0)throw Error('The first sheet must include a Ledger Name column.');
 const header=rows[headerIndex],nameCol=Object.keys(header).find(key=>['name','ledger name','ledger'].includes(header[key].trim().toLowerCase()))!,groupCol=Object.keys(header).find(key=>['parent','group','ledger group'].includes(header[key].trim().toLowerCase()));
 return validateTallyLedgers(rows.slice(headerIndex+1).filter(row=>row[nameCol]?.trim()).map(row=>({name:row[nameCol],group:groupCol?row[groupCol]||null:null})));
}
