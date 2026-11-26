import 'server-only';
import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';
import type {createServiceAdmin} from '../supabase/service-admin';
import type {SemanticCache,SemanticCacheEntry} from './workers-ai.mjs';

// Domain-separated subkeys from the existing server-only processing key. Neither
// raw signatures nor plaintext AI suggestions are written to the database cache.
export function createSemanticCache(db:ReturnType<typeof createServiceAdmin>,documentId:string):SemanticCache|undefined{
 const secret=process.env.BANKVERTO_PROCESSING_INPUT_KEY?.trim();
 if(!secret||!/^([0-9a-f]{64})$/i.test(secret))return;
 const key=Buffer.from(secret,'hex');
 const hashKey=createHmac('sha256',key).update('bankverto-semantic-cache-signature-v1').digest();
 const cipherKey=createHmac('sha256',key).update('bankverto-semantic-cache-cipher-v1').digest();
 let scopePromise:Promise<string|null>|undefined;
 const scope=()=>scopePromise??=(async()=>{
  try{
   const r=await db.rpc('statement_semantic_cache_scope',{p_document_id:documentId});
   const sc=Array.isArray(r.data)&&r.data.length===1?r.data[0]:null;
   return !r.error&&sc?.user_id&&sc?.workspace_id?JSON.stringify([sc.user_id,sc.workspace_id,sc.client_id??null]):null;
  }catch{return null;}
 })();
 const hash=(signature:string,scopeKey:string)=>createHmac('sha256',hashKey).update(JSON.stringify([scopeKey,signature])).digest('hex');
 const seal=(entry:SemanticCacheEntry,digest:string)=>{
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',cipherKey,nonce);
  cipher.setAAD(Buffer.from('semantic-cache-v1:'+digest));
  return Buffer.concat([nonce,cipher.update(JSON.stringify(entry),'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url');
 };
 const open=(value:string,digest:string):SemanticCacheEntry|null=>{
  try{
   const bytes=Buffer.from(value,'base64url');
   if(bytes.length<29||bytes.length>3072)return null;
   const decipher=createDecipheriv('aes-256-gcm',cipherKey,bytes.subarray(0,12));
   decipher.setAAD(Buffer.from('semantic-cache-v1:'+digest));decipher.setAuthTag(bytes.subarray(-16));
   return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]).toString('utf8'));
  }catch{return null;}
 };
 return {
  async read(keys){
   const result=new Map<string,SemanticCacheEntry>();
   const scopeKey=await scope();if(!scopeKey)return result;
   const hashes=new Map(keys.map(k=>[hash(k,scopeKey),k]));
   try{
    const r=await db.rpc('read_statement_semantic_cache',{p_document_id:documentId,p_hashes:[...hashes.keys()]});
    if(r.error||!Array.isArray(r.data))return result;
    for(const row of r.data){
     const k=hashes.get(row.signature_hash),entry=k&&open(row.sealed_result,row.signature_hash);
     if(k&&entry)result.set(k,entry);
    }
   }catch{/* Cache is optional; do not block a statement. */}
   return result;
  },
  async write(entries){
   try{
    const scopeKey=await scope();if(!scopeKey)return;
    await db.rpc('write_statement_semantic_cache',{p_document_id:documentId,p_entries:[...entries].map(([signature,entry])=>{
     const digest=hash(signature,scopeKey);
     return {signature_hash:digest,sealed_result:seal(entry,digest)};
    })});
   }catch{/* Cache is optional; the financial ledger remains authoritative. */}
  },
 };
}
