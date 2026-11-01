import type {Upload} from 'tus-js-client';

const PREFIX='bankverto-resume:v3:',TUS='bankverto-tus:v3:',SEED=PREFIX+'seed';
export const UPLOAD_SESSION_ENDED='bankverto-upload-session-ended';
export const UPLOAD_RESUME_TTL_MS=24*60*60*1000;
type Seed={secret:string;expiresAt:number};
type Reference={id:string;expiresAt:number};
type Previous=Awaited<ReturnType<Upload['findPreviousUploads']>>[number];
type UrlStorage=NonNullable<ConstructorParameters<typeof Upload>[1]['urlStorage']>;
type Context={userId:string;workspaceId:string;clientId?:string|null;checksum:string;filename:string};
let memorySeed:Seed|undefined,generation=0;
const memory=new Map<string,string>();
const encode=(value:Uint8Array)=>btoa(String.fromCharCode(...value));
const decode=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const bytes=(value:string)=>new TextEncoder().encode(value);
function read(key:string){try{return localStorage.getItem(key)??memory.get(key)??null}catch{return memory.get(key)??null}}
function write(key:string,value:string){memory.set(key,value);try{localStorage.setItem(key,value)}catch{}}
function remove(key:string){memory.delete(key);try{localStorage.removeItem(key)}catch{}}
function keys(){const out=new Set(memory.keys());try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key)out.add(key)}}catch{}return [...out]}
function ours(key:string){return key.startsWith(PREFIX)||key.startsWith(TUS)||key.startsWith('bankverto-upload:')||key.startsWith('tus::bankverto:')}
function purge(notify:boolean){generation++;memorySeed=undefined;for(const key of keys())if(ours(key))remove(key);if(notify&&typeof window!=='undefined')window.dispatchEvent(new Event(UPLOAD_SESSION_ENDED))}
export function clearUploadResumeState(){purge(true)}
export function pruneUploadResumeState(){
 for(const key of keys())if(ours(key)){
  if(key.startsWith('bankverto-upload:')||key.startsWith('tus::bankverto:')){remove(key);continue}
  try{const item=JSON.parse(read(key)||'null');if(!item||!Number.isFinite(item.expiresAt)||item.expiresAt<=Date.now()||item.expiresAt>Date.now()+UPLOAD_RESUME_TTL_MS)remove(key)}catch{remove(key)}
 }
 if(memorySeed&&memorySeed.expiresAt<=Date.now()){generation++;memorySeed=undefined}
}
function seed():Seed{
 pruneUploadResumeState();
 try{const saved=JSON.parse(read(SEED)||'null') as Seed|null;if(saved?.secret&&decode(saved.secret).length===32&&saved.expiresAt>Date.now()){memorySeed=saved;return saved}}catch{}
 if(!memorySeed||memorySeed.expiresAt<=Date.now())memorySeed={secret:encode(crypto.getRandomValues(new Uint8Array(32))),expiresAt:Date.now()+UPLOAD_RESUME_TTL_MS};
 write(SEED,JSON.stringify(memorySeed));return memorySeed;
}
async function keyFor(value:Seed,purpose:string){
 const root=await crypto.subtle.importKey('raw',decode(value.secret),'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:bytes('bankverto-upload-resume-v3'),info:bytes(purpose)},root,
  purpose==='lookup'?{name:'HMAC',hash:'SHA-256',length:256}:{name:'AES-GCM',length:256},false,purpose==='lookup'?['sign']:['encrypt','decrypt']);
}
export async function uploadResumeReference(context:Context):Promise<{key:string;id:string}>{
 const value=seed(),epoch=generation;
 const signature=await crypto.subtle.sign('HMAC',await keyFor(value,'lookup'),bytes(JSON.stringify([context.userId,context.workspaceId,context.clientId||'',context.checksum,context.filename])));
 if(epoch!==generation)throw new DOMException('Session ended.','AbortError');
 const key=PREFIX+Array.from(new Uint8Array(signature),x=>x.toString(16).padStart(2,'0')).join('');
 try{const saved=JSON.parse(read(key)||'null') as Reference|null;if(saved&&/^[0-9a-f-]{36}$/i.test(saved.id)&&saved.expiresAt>Date.now())return{key,id:saved.id}}catch{}
 const entry={id:crypto.randomUUID(),expiresAt:value.expiresAt};write(key,JSON.stringify(entry));return{key,id:entry.id};
}
export function forgetUploadResume(key:string){remove(key);remove(TUS+key.slice(PREFIX.length))}
export function rememberUploadResume(key:string,id:string){
 if(!/^[0-9a-f-]{36}$/i.test(id)||!key.startsWith(PREFIX))throw new Error('Invalid resume reference.');
 const value=seed();write(key,JSON.stringify({id,expiresAt:value.expiresAt}));
}
export function uploadUrlStorage(fingerprint:string):UrlStorage{
 const value=seed(),epoch=generation,storageKey=TUS+fingerprint.slice(PREFIX.length);
 const find=async():Promise<Previous[]>=>{
  if(epoch!==generation||value.expiresAt<=Date.now())return [];
  try{
   const item=JSON.parse(read(storageKey)||'null');if(!item||item.expiresAt<=Date.now())return [];
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(item.nonce),additionalData:bytes(storageKey+':'+item.expiresAt)},await keyFor(value,'tus'),decode(item.ciphertext));
   if(epoch!==generation)return [];
   const data=JSON.parse(new TextDecoder().decode(plain));
   return [{...data,metadata:{},parallelUploadUrls:null,urlStorageKey:storageKey}];
  }catch{remove(storageKey);return []}
 };
 return{findAllUploads:find,findUploadsByFingerprint:async key=>key===fingerprint?find():[],
  removeUpload:async()=>remove(storageKey),
  addUpload:async(_key,upload)=>{
   if(epoch!==generation||value.expiresAt<=Date.now()||!upload.uploadUrl)return storageKey;
   const nonce=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:bytes(storageKey+':'+value.expiresAt)},await keyFor(value,'tus'),bytes(JSON.stringify({uploadUrl:upload.uploadUrl,size:upload.size,creationTime:upload.creationTime})));
   if(epoch===generation)write(storageKey,JSON.stringify({ciphertext:encode(new Uint8Array(cipher)),nonce:encode(nonce),expiresAt:value.expiresAt}));
   return storageKey;
  }};
}
