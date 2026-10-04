const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const timeFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'UTC'});
export function formatDate(value:string){const date=new Date(value);return Number.isFinite(date.getTime())?dateFormat.format(date):'—'}
export function formatDateTime(value:string){const date=new Date(value);return Number.isFinite(date.getTime())?timeFormat.format(date)+' UTC':'—'}
