export function withUploadSignal<T>(promise:PromiseLike<T>,signal:AbortSignal):Promise<T>{
 return new Promise((resolve,reject)=>{
  const abort=()=>reject(signal.reason??new DOMException('Upload stopped.','AbortError'));
  if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
}
/** Bound headers and body reads, and preserve caller cancellation. */
export async function uploadRequest(url:string,init:RequestInit={},signal?:AbortSignal,timeoutMs=30_000):Promise<Response>{
 signal??=init.signal??undefined;
 const controller=new AbortController();
 const abort=()=>controller.abort(signal?.reason??new DOMException('Upload stopped.','AbortError'));
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>controller.abort(new DOMException('Upload request timed out.','TimeoutError')),timeoutMs);
 try{
  controller.signal.throwIfAborted();
  const response=await withUploadSignal(fetch(url,{...init,signal:controller.signal}),controller.signal);
  const body=await withUploadSignal(response.text(),controller.signal);
  controller.signal.throwIfAborted();
  return new Response([204,205,304].includes(response.status)?null:body,{status:response.status,statusText:response.statusText,headers:response.headers});
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
