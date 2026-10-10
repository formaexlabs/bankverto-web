type Scope={from:string;to:string;historyDays:number;tier:string};
export function assistantReply(result:unknown,fallback:string,scope:Scope){
 const payload=result&&typeof result==='object'?result as Record<string,unknown>:{};
 const ai=payload.provider==='cloudflare_workers_ai'&&typeof payload.answer==='string'&&payload.answer.trim().length>0&&payload.answer.length<=16000;
 return {
  answer:ai?(payload.answer as string).trim():fallback,
  provider:ai?'cloudflare_workers_ai':'deterministic',
  date_range:{from:scope.from,to:scope.to},
  history_days:scope.historyDays,
  assistant_tier:scope.tier,
 };
}
