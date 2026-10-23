import data from './currency-data.json';

export type BillingPrice = {currency:string;amount_minor:number;provider_plan_id?:string};
export type CurrencyCatalog = {plans:Record<string,Record<string,BillingPrice>>;packs:Record<string,Record<string,BillingPrice>>};

export function currencyExponent(currency:string):number {
 const exponent=(data.providerExponents as Record<string,number>)[currency];
 if(exponent===undefined)throw new Error('Unsupported billing currency');
 return exponent;
}

export function suggestedCurrency(country:string|null):string|null {
 return country ? (data.countryCurrency as Record<string,string>)[country.toUpperCase()]||null : null;
}

/** Location selects a catalogue currency, never an exchange-rate estimate. */
export function automaticBillingCurrency(catalog:CurrencyCatalog,suggestion:string|null):string {
 if(!suggestion||suggestion==='INR')return 'INR';
 const enabled=Object.values(catalog.plans).concat(Object.values(catalog.packs))
  .some(prices=>prices[suggestion]?.currency===suggestion);
 return enabled?suggestion:'INR';
}

export function formatMinor(amount:number,currency:string):string {
 if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid price');
 const exponent=currencyExponent(currency),scale=BigInt(10**exponent),minor=BigInt(amount);
 const fraction=new Intl.NumberFormat(undefined,{minimumIntegerDigits:Math.max(1,exponent),useGrouping:false}).format(Number(minor%scale));
 return new Intl.NumberFormat(undefined,{style:'currency',currency,currencyDisplay:'code',
  minimumFractionDigits:exponent,maximumFractionDigits:exponent})
  .formatToParts(minor/scale).map(part=>part.type==='fraction'?fraction:part.value).join('');
}

export function priceFor(catalog:CurrencyCatalog|null,kind:'plans'|'packs',code:string,currency:string,amountInr:number|null,providerPlanId?:string|null):BillingPrice|null {
 if(currency==='INR'&&amountInr!==null)return {currency,amount_minor:amountInr,...(providerPlanId?{provider_plan_id:providerPlanId}:{})};
 return catalog?.[kind]?.[code]?.[currency]||null;
}
