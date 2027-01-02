/** One policy per response; the proxy supplies an unpredictable request nonce. */
export function securityPolicy(nonce:string,supabaseUrl:string,development=false,designPreview=false,trial:'challenge'|'upload'|null=null){
 if(!/^[A-Za-z0-9+/=_-]{20,128}$/.test(nonce))throw Error('Invalid CSP nonce');
 // The explicitly enabled, credential-free design preview never permits provider connections.
 if(designPreview)return [
  "default-src 'self'",
  `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
  `style-src 'self' 'unsafe-inline'`,
  "style-src-attr 'unsafe-inline'",
  "connect-src 'self'", "img-src 'self' data: blob:", "font-src 'self'",
  "frame-src 'none'", "worker-src 'self' blob:", "object-src 'none'",
  "base-uri 'self'", "form-action 'none'", "frame-ancestors 'none'", "upgrade-insecure-requests",
 ].join('; ');
 // The third-party challenge runs only before file selection. The upload
 // document deliberately excludes third-party scripts, frames and connections.
 if(trial)return [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${trial==='challenge'?' https://challenges.cloudflare.com':''}`,
  `style-src 'self' 'unsafe-inline'`, "style-src-attr 'unsafe-inline'",
  "connect-src 'self'", "img-src 'self' data: blob:", "font-src 'self'",
  trial==='challenge'?'frame-src https://challenges.cloudflare.com':"frame-src 'none'",
  "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "upgrade-insecure-requests",
 ].join('; ');
 const url=new URL(supabaseUrl);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid Supabase origin');
 const origin=url.origin, websocket='wss://'+url.host;
 const storage=new URL(origin);
 if(storage.hostname.endsWith('.supabase.co'))storage.hostname=storage.hostname.replace('.supabase.co','.storage.supabase.co');
 const storageOrigin=storage.origin;
 return [
  "default-src 'self'",
  `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://checkout.razorpay.com${development?" 'unsafe-eval'":''}`,
  `style-src 'self' 'unsafe-inline'`,
  // React layout styles and the checkout overlay use style attributes, not executable scripts.
  "style-src-attr 'unsafe-inline'",
  `connect-src 'self' ${origin} ${storageOrigin} ${websocket} https://*.razorpay.com https://us.i.posthog.com${development?' ws:':''}`,
  `img-src 'self' data: blob: ${origin} ${storageOrigin} https://*.razorpay.com`,
  "font-src 'self'",
  `frame-src 'self' blob: ${origin} ${storageOrigin} https://*.razorpay.com`,
  "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ...(!development?['upgrade-insecure-requests']:[]),
 ].join('; ');
}

/**
 * Cacheable non-nonce CSP strictly for static public marketing/legal routes
 * with zero authenticated session state and zero untrusted user HTML.
 * Authenticated, app, auth, admin, and API routes MUST continue using `securityPolicy(nonce, ...)`.
 */
export function publicSecurityPolicy(supabaseUrl:string,development=false){
 const url=new URL(supabaseUrl);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid Supabase origin');
 const origin=url.origin, websocket='wss://'+url.host;
 const storage=new URL(origin);
 if(storage.hostname.endsWith('.supabase.co'))storage.hostname=storage.hostname.replace('.supabase.co','.storage.supabase.co');
 const storageOrigin=storage.origin;
 return [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${development?" 'unsafe-eval'":''}`,
  "style-src 'self' 'unsafe-inline'",
  "style-src-attr 'unsafe-inline'",
  `connect-src 'self' ${origin} ${storageOrigin} ${websocket} https://*.razorpay.com https://us.i.posthog.com${development?' ws:':''}`,
  `img-src 'self' data: blob: ${origin} ${storageOrigin} https://*.razorpay.com`,
  "font-src 'self'",
  `frame-src 'self' blob: ${origin} ${storageOrigin} https://*.razorpay.com`,
  "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ...(!development?['upgrade-insecure-requests']:[]),
 ].join('; ');
}
