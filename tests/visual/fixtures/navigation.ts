import {fixturePath,fixtureHref} from './path';
// Test-only router boundary. No production module imports this file.
export const usePathname=()=>fixturePath();
export const useSearchParams=()=>new URLSearchParams(location.search);
export const useParams=()=>({});
export const useRouter=()=>({push:(href:string)=>location.assign(fixtureHref(href)),replace:(href:string)=>location.replace(fixtureHref(href)),refresh:()=>location.reload(),prefetch:()=>Promise.resolve(),back:()=>history.back()});
export function redirect(href:string):never{throw Error('Unexpected fixture redirect: '+href)}
export function notFound():never{throw Error('Unexpected fixture notFound')}
