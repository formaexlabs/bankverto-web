/** Validate untrusted request bodies before building database queries. */
export function isRecord(value:unknown):value is Record<string,unknown>{
 return typeof value==='object'&&value!==null&&!Array.isArray(value);
}
export function isUUID(value:unknown):value is string{
 return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function ledgerMapping(value:unknown):{categoryId:string;ledgerAccount:string;taxCode:string|null}|null{
 if(!isRecord(value)||!isUUID(value.categoryId)||typeof value.ledgerAccount!=='string'||!value.ledgerAccount.trim()||value.ledgerAccount.length>200)return null;
 if(value.taxCode!=null&&(typeof value.taxCode!=='string'||value.taxCode.length>100))return null;
 return {categoryId:value.categoryId,ledgerAccount:value.ledgerAccount.trim(),taxCode:typeof value.taxCode==='string'?value.taxCode.trim()||null:null};
}
export function reconciliationUpdate(value:unknown):{id:string;status:'open'|'matched'|'ignored'}|null{
 if(!isRecord(value)||!isUUID(value.id)||!['open','matched','ignored'].includes(String(value.status)))return null;
 if(typeof value.status!=='string')return null;
 return {id:value.id,status:value.status as 'open'|'matched'|'ignored'};
}
export function ruleCreate(value:unknown):{name:string;pattern:string;merchantName:string|null;categoryId:string|null;ledgerAccount?:string|null;voucherTypeOverride?:string|null}|null{
 if(!isRecord(value)||typeof value.name!=='string'||!value.name.trim()||value.name.length>200||typeof value.pattern!=='string'||value.pattern.trim().length<3||value.pattern.length>500)return null;
 if(value.merchantName!=null&&(typeof value.merchantName!=='string'||value.merchantName.length>200))return null;
 if(value.categoryId!=null&&!isUUID(value.categoryId))return null;
 const merchantName=typeof value.merchantName==='string'?value.merchantName.trim()||null:null;
 const categoryId=isUUID(value.categoryId)?value.categoryId:null;
 if(value.ledgerAccount!=null&&(typeof value.ledgerAccount!=='string'||value.ledgerAccount.trim().length>160))return null;
 if(value.voucherTypeOverride!=null&&!['Payment','Receipt','Contra'].includes(String(value.voucherTypeOverride)))return null;
 const ledgerAccount=typeof value.ledgerAccount==='string'?value.ledgerAccount.trim()||null:null;
 const voucherTypeOverride=typeof value.voucherTypeOverride==='string'?value.voucherTypeOverride:null;
 if(!merchantName&&!categoryId&&!ledgerAccount&&!voucherTypeOverride)return null;
 return {name:value.name.trim(),pattern:value.pattern.trim(),merchantName,categoryId,...(Object.hasOwn(value,'ledgerAccount')?{ledgerAccount}:{}),...(Object.hasOwn(value,'voucherTypeOverride')?{voucherTypeOverride}:{})};
}
