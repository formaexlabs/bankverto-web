import {xmlText,type Voucher} from './accounting';
import {filterBankLedgers,isBankOrCashGroup,validateTallyLedgers,type TallyLedger} from './tally-ledgers';
const key=(name:string)=>name.trim().toLocaleLowerCase('en');
const exact=(name:unknown):name is string=>typeof name==='string'&&name.length>0&&name.length<=160&&name===name.trim()&&!/[\x00-\x1f]/.test(name);

export function normalizeTallyParentGroup(group:string|null|undefined):string|null{
 const trimmed=(group??'').trim();
 if(!trimmed)return null;
 const lower=trimmed.toLowerCase();
 if(lower==='bank account'||lower==='bank accounts')return 'Bank Accounts';
 if(lower==='bank od a/c'||lower==='bank occ a/c'||lower==='bank od')return 'Bank OD A/c';
 if(lower==='cash-in-hand'||lower==='cash in hand')return 'Cash-in-Hand';
 return trimmed;
}

export function persistTallyMasterLedgers(input:unknown):TallyLedger[]{
 return validateTallyLedgers(input).map(entry=>({
  name:entry.name,
  group:normalizeTallyParentGroup(entry.group),
 }));
}

function decodeNumericCodePoint(raw:string,radix:10|16):string|null{
 const cp=Number.parseInt(raw,radix);
 if(!Number.isInteger(cp)||cp<0||cp>0x10ffff)return null;
 if((cp<0x20&&cp!==0x09&&cp!==0x0a&&cp!==0x0d)||
  (cp>=0xd800&&cp<=0xdfff)||
  (cp>=0xfdd0&&cp<=0xfdef)||
  (cp&0xffff)===0xfffe||(cp&0xffff)===0xffff)return null;
 return String.fromCodePoint(cp);
}

function decodeXmlEntities(value:string):string{
 return value.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-fA-F]+));/g,(match,entity?:string,dec?:string,hex?:string)=>{
  if(entity==='amp')return '&';
  if(entity==='lt')return '<';
  if(entity==='gt')return '>';
  if(entity==='quot')return '"';
  if(entity==='apos')return "'";
  if(dec!==undefined)return decodeNumericCodePoint(dec,10)??'';
  if(hex!==undefined)return decodeNumericCodePoint(hex,16)??'';
  return match;
 });
}

export function suggestInlineMasterGroup(hint:{
 direction?:string|null;
 categoryKind?:string|null;
 ledgerKind?:string|null;
 coaGroup?:string|null;
}):string{
 const normalizedCoa=normalizeTallyParentGroup(hint.coaGroup);
 if(normalizedCoa)return normalizedCoa;
 if(hint.ledgerKind==='cash')return 'Cash-in-Hand';
 if(hint.ledgerKind==='bank')return 'Bank Accounts';
 if(hint.categoryKind==='expense')return 'Indirect Expenses';
 if(hint.categoryKind==='income')return 'Indirect Incomes';
 return 'Suspense A/c';
}

export function parseTallyXmlMasterLedgers(xmlSource:string):TallyLedger[]{
 if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xmlSource))throw Error('XML declarations with external entities are not supported.');
 const matches=[...xmlSource.matchAll(/<LEDGER\b([^>]*?)(?:\/>|>([\s\S]*?)<\/LEDGER>)/gi)];
 const parsed=matches.map(([,attrs,inner=''])=>{
  const attrMatch=attrs.match(/\bNAME\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const attrName=attrMatch?(attrMatch[1]??attrMatch[2]??''):'';
  const tagName=inner.match(/<NAME[^>]*>([\s\S]*?)<\/NAME>/i)?.[1]??'';
  const parent=inner.match(/<PARENT[^>]*>([\s\S]*?)<\/PARENT>/i)?.[1]??null;
  return {
   name:decodeXmlEntities(attrName||tagName).trim(),
   group:parent?decodeXmlEntities(parent).trim():null,
  };
 }).filter(entry=>entry.name.length>0);
 return persistTallyMasterLedgers(parsed);
}

export {filterBankLedgers,isBankOrCashGroup};

export function missingTallyMasters(vouchers:Voucher[],chartInput:unknown,bank:string,suspense:string){
 const chart=validateTallyLedgers(chartInput);
 const existing=new Set(chart.map(x=>key(x.name)));
 // The chart must explicitly contain both saved base ledgers. Never create
 // bank, suspense, Contra or linked-bill masters via this generic generator.
 if(!chart.some(e=>e.name===bank)||!chart.some(e=>e.name===suspense))return {names:[],groups:[]};
 const groups=[...new Set(chart.flatMap(x=>x.group?[x.group]:[]))].sort((a,b)=>a.localeCompare(b));
 const candidates=new Map<string,string>(),blocked=new Set<string>();
 for(const voucher of vouchers){
  for(let i=0;i<voucher.entries.length;i++){
   const entry=voucher.entries[i],name=entry.ledger,k=key(name);
   if(existing.has(k))continue;
   if(voucher.type==='Contra'||entry.billAllocations?.length||i===0&&voucher.invoiceNumber||!exact(name)||k===key(bank)||k===key(suspense)){blocked.add(k);continue;}
   const previous=candidates.get(k);
   if(previous&&previous!==name)blocked.add(k);
   else candidates.set(k,name);
  }
 }
 const names=[...candidates].filter(([k])=>!blocked.has(k)).map(([,name])=>name).sort((a,b)=>a.localeCompare(b));
 // A bounded separate master file; larger charts need manual ledger setup.
 return {names:names.length<=100?names:[],groups:groups.length<=100?groups:[]};
}

export function tallyMasterXml(
  company:string,
  choices:unknown,
  allowed:{names:string[];groups:string[]},
  options?:{enforceCompanyName?:boolean},
){
 const trimmedCompany=(company??'').trim();
 if(trimmedCompany.length>160||/[\x00-\x1f]/.test(company??''))throw Error('Choose 1–100 missing ledgers and their exact parent groups.');
 const includeCompany=Boolean(trimmedCompany)&&options?.enforceCompanyName!==false;
 if(options?.enforceCompanyName!==false&&!exact(company))throw Error('Choose 1–100 missing ledgers and their exact parent groups.');
 if(!Array.isArray(choices)||choices.length<1||choices.length>100)throw Error('Choose 1–100 missing ledgers and their exact parent groups.');
 const names=new Set(allowed.names),groups=new Set(allowed.groups),seen=new Set<string>();
 const entries=choices.map(row=>{
  if(!row||typeof row!=='object'||Object.keys(row).some(k=>!['name','group'].includes(k))||!exact(row.name)||!exact(row.group)||!names.has(row.name)||!groups.has(row.group)||seen.has(key(row.name)))throw Error('Choose each missing ledger once and select an existing chart group.');
  seen.add(key(row.name));
  return '<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="'+xmlText(row.name)+'" ACTION="Create"><NAME>'+xmlText(row.name)+'</NAME><PARENT>'+xmlText(row.group)+'</PARENT></LEDGER></TALLYMESSAGE>';
 });
 // Master and voucher imports are distinct Tally operations. No Alter,
 // opening balances, inferred groups or transaction entries are emitted.
 const staticVars=includeCompany?'<STATICVARIABLES><SVCURRENTCOMPANY>'+xmlText(trimmedCompany)+'</SVCURRENTCOMPANY></STATICVARIABLES>':'';
 return '<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME>'+staticVars+'</REQUESTDESC><REQUESTDATA>'+entries.join('')+'</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>';
}
