// Presentation only: this allow-list does not grant access or redirect sessions.
const authPages=new Set(['/login','/signup','/forgot-password','/reset-password']);
export function isAuthShellPage(pathname:string):boolean{return authPages.has(pathname)}
