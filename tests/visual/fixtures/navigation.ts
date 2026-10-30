// Test-only router boundary. The real Next context objects are stable between
// renders; keeping their identities stable also prevents artificial effect loops.
import { fixturePath, fixtureHref } from './path';
const params = new URLSearchParams(location.search);
const router = { push: (href: string) => location.assign(fixtureHref(href)), replace: (href: string) => location.replace(fixtureHref(href)), refresh: () => location.reload(), prefetch: () => Promise.resolve(), back: () => history.back() };
const routeParams = {};
export const usePathname = () => fixturePath();
export const useSearchParams = () => params;
export const useParams = () => routeParams;
export const useRouter = () => router;
export function redirect(href: string): never { throw Error('Unexpected fixture redirect: ' + href); }
export function notFound(): never { throw Error('Unexpected fixture notFound'); }
