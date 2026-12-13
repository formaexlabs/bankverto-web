export function createTimeoutSignal(ms: number, parent?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    const timeout = AbortSignal.timeout(ms);
    if (!parent) {
      return { signal: timeout, cleanup: () => undefined };
    }
    if (typeof AbortSignal.any === 'function') {
      return { signal: AbortSignal.any([parent, timeout]), cleanup: () => undefined };
    }
  }

  const controller = new AbortController();
  const onParentAbort = () => controller.abort((parent as any)?.reason);
  if (parent) {
    if (parent.aborted) {
      controller.abort((parent as any).reason);
      return { signal: controller.signal, cleanup: () => undefined };
    }
    parent.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => {
    const err = new Error('The operation timed out.');
    err.name = 'TimeoutError';
    controller.abort(err);
  }, ms);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (parent) parent.removeEventListener('abort', onParentAbort);
    },
  };
}
