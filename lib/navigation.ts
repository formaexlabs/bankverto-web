const privatePage = /^\/(dashboard|transactions|analytics|assistant|merchant-memory|upload|ca|settings|billing|admin|statements|workspaces|accounts|budgets|plan|reports|subscriptions)(\/|$)/;

export function isProtectedPage(pathname: string): boolean {
 return privatePage.test(pathname);
}

// Auth destinations must stay on known application pages, never API endpoints
// or another origin. The query is preserved for invitations and workspace links.
export function safeReturnTo(value: unknown, fallback = '/workspaces'): string {
 if(typeof value !== 'string' || value.length > 4096 || !value.startsWith('/') || value.startsWith('//') || /[\u0000-\u0020\\]/.test(value)) return fallback;
 try {
  const url = new URL(value, 'https://bankverto.invalid');
  if(url.origin !== 'https://bankverto.invalid' || !(isProtectedPage(url.pathname)||url.pathname==='/support'||url.pathname==='/policies'||url.pathname==='/privacy')) return fallback;
  return url.pathname + url.search + url.hash;
 } catch { return fallback; }
}
