/** A selection hint only. Callers must still authorize against actual memberships. */
export function requestedCAWorkspace(request: Request): string | undefined {
  const explicit = new URL(request.url).searchParams.get('workspaceId');
  if (explicit) return explicit;
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)bankverto_ca_workspace=([^;]*)/)?.[1];
  if (!cookie) return undefined;
  try { return decodeURIComponent(cookie) || undefined; } catch { return undefined; }
}
