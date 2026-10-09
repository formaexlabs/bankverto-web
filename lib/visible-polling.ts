/** Catch up immediately after a suspended tab returns, without overlapping polls. */
export function startVisiblePolling(
  refresh: () => void | Promise<void>,
  intervalMs: number,
  onError: (error: unknown) => void = () => {},
  page: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener"> = document,
  surface: Pick<Window, "addEventListener" | "removeEventListener"> = window,
) {
  let stopped = false;
  let pending = false;
  const poll = () => {
    if (stopped || pending || page.visibilityState !== "visible") return;
    pending = true;
    Promise.resolve().then(refresh).catch(error => { if (!stopped) onError(error); }).finally(() => { pending = false; });
  };
  const timer = setInterval(poll, intervalMs);
  page.addEventListener("visibilitychange", poll);
  surface.addEventListener("focus", poll);
  surface.addEventListener("pageshow", poll);
  return () => {
    stopped = true;
    clearInterval(timer);
    page.removeEventListener("visibilitychange", poll);
    surface.removeEventListener("focus", poll);
    surface.removeEventListener("pageshow", poll);
  };
}
