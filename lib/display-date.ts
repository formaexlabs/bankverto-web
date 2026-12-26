const dateFormat=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
const dayMonthFormat=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
const yearFormat=new Intl.DateTimeFormat('en-IN',{year:'numeric',timeZone:'Asia/Kolkata'});
const timeFormat=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Kolkata'});
function parseDisplayDate(value:string|null|undefined):Date|null{if(value==null||String(value).trim()==='')return null;const date=new Date(value);return Number.isFinite(date.getTime())?date:null}
export function formatDate(value:string|null|undefined){const date=parseDisplayDate(value);return date?dateFormat.format(date):'—'}
export function formatDateParts(value:string|null|undefined){const date=parseDisplayDate(value);if(!date)return {dayMonth:'—',year:''};return {dayMonth:dayMonthFormat.format(date),year:yearFormat.format(date)}}
export function formatDateTime(value:string|null|undefined){const date=parseDisplayDate(value);return date?timeFormat.format(date)+' IST':'—'}
