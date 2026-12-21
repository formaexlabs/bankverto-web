import type {ExtractedPage} from './workers-ai.mjs';
export type PageBinding = {workspaceId:string;documentId:string;jobId:string;sha256:string;model:string;page:number;pageCount:number};
export type SealedCheckpoint = {version:string;nonce:string;ciphertext:string};
export function sealPageCheckpoint(binding:PageBinding, extracted:ExtractedPage):SealedCheckpoint;
export function openPageCheckpoint(binding:PageBinding, checkpoint:unknown):ExtractedPage;
export function isSafeContinuation(job:{progress:number;continuations?:number;continuation_units?:number},chunks:ReadonlyArray<{status:string}>):boolean;
export function attachStatementHeader<T extends object>(extracted:T, header:string|null|undefined):T&{statementHeader?:string};
export function restoreStatementHeader(current:string, saved:unknown):string;
