const dateFormat=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
const timeFormat=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Kolkata'});
export function formatDate(value:string){const date=new Date(value);return Number.isFinite(date.getTime())?dateFormat.format(date):'—'}
export function formatDateTime(value:string){const date=new Date(value);return Number.isFinite(date.getTime())?timeFormat.format(date)+' IST':'—'}
