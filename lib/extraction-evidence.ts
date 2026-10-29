import {isRecord} from './request-validation';

/** Provider evidence is untrusted; only bounded text is shown in source review. */
export function narrationReadings(value:unknown):{first:string;second:string}[]{
 if(!isRecord(value))return [];
 const pairs:{first:string;second:string}[]=[];
 const repairs=Array.isArray(value.narration_glyph_recovery)?value.narration_glyph_recovery:[];
 for(const repair of repairs.slice(0,4))if(isRecord(repair)&&typeof repair.original==='string'&&typeof repair.recovered==='string'&&repair.original!==repair.recovered){
  pairs.push({first:repair.original.slice(0,500),second:repair.recovered.slice(0,500)});
 }
 const consensus=isRecord(value.ocr_consensus)?value.ocr_consensus:null;
 const candidates=consensus?.narration_candidates;
 if(Array.isArray(candidates)&&typeof candidates[0]==='string'&&typeof candidates[1]==='string'&&candidates[0]!==candidates[1])pairs.push({first:candidates[0].slice(0,500),second:candidates[1].slice(0,500)});
 return pairs;
}

/** Class labels only: provider payloads cannot supply executable corrections. */
export function financialFaultLabel(value:unknown):string|null{
 if(!isRecord(value)||!isRecord(value.candidate_fix)||value.candidate_fix.auto_applied!==false)return null;
 return ({balance_cell:'Possible balance transcription error',possible_direction_flip:'Possible debit/credit direction error',amount_or_missing_row:'Possible amount error or missing row'} as Record<string,string>)[String(value.candidate_fix.class)]||null;
}
export function reviewFieldLabel(field:string){
 return ({date_order:'Date order requires confirmation',endpoint_corroboration:'First or last row lacks independent endpoint evidence',balance:'Running balance needs source review'} as Record<string,string>)[field]||field.replace(/_/g,' ');
}
