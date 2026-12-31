import type {SemanticClassification} from '../semantic-enrichment.mjs';
type Row={statement_sequence:number;direction:'credit'|'debit';narration:string;possible_adjustment?:boolean};
type Payload={batch_id:string;source_sha256:string;rows:Row[]};
type Proposal={sequence:number;category:string|null;title:string|null;evidence:string;kind:string;is_p2p:boolean;confidence:number|null;model?:string};
export function runSemanticBatches(options:{signal:AbortSignal;consent:()=>Promise<boolean>;claim:()=>Promise<unknown>;classify:(rows:Array<{direction:'credit'|'debit';rawNarration:string;possibleAdjustment?:boolean}>)=>Promise<SemanticClassification[]>;save:(payload:Payload,proposals:Proposal[])=>Promise<unknown>;diagnostic?:(event:Record<string,unknown>)=>void;maxBatches?:number;maxConcurrency?:number;mayClaim?:()=>boolean}):Promise<'continue'|'complete'|'interrupted'|'consent_required'>;
