/** Bound SDK requests without changing caller cancellation or request options. */
export function serviceFetch(input:RequestInfo|URL,init?:RequestInit,timeoutMs=30000){
 const caller=init?.signal??(input instanceof Request?input.signal:undefined);
 const deadline=AbortSignal.timeout(timeoutMs);
 return fetch(input,{...init,signal:caller?AbortSignal.any([caller,deadline]):deadline});
}
