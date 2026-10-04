export function validCalendarDate(value:string):boolean {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const timestamp=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===value;
}

export function filterRangeError({from,to,min,max}:{from:string;to:string;min:string;max:string}):string {
 if([from,to].some(value=>value&&!validCalendarDate(value)))return 'Choose valid calendar dates.';
 if([min,max].some(value=>value&&!/^\d{1,15}(?:\.\d{1,3})?$/.test(value)))return 'Enter non-negative amounts with up to three decimal places.';
 if(from&&to&&from>to)return 'The start date must not be after the end date.';
 if(min&&max&&Number(min)>Number(max))return 'The minimum amount must not exceed the maximum amount.';
 return '';
}
