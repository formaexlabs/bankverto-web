import type {HttpStack} from 'tus-js-client';

/** Bound silent network requests while allowing slow transfers that progress. */
export function resumableHttpStack(stack: HttpStack, idleMs = 120_000): HttpStack {
  return {
    getName: () => stack.getName(),
    createRequest(method, url) {
      const request = stack.createRequest(method, url);
      const send = request.send.bind(request);
      const abort = request.abort.bind(request);
      const setProgressHandler = request.setProgressHandler.bind(request);
      let resetTimeout = () => {};
      let cancelPending = () => {};
      request.abort = () => {
        cancelPending();
        return abort();
      };
      request.setProgressHandler = handler => setProgressHandler(sent => {
        resetTimeout();
        handler(sent);
      });
      request.send = body => new Promise((resolve, reject) => {
        let settled = false;
        let timer: ReturnType<typeof setTimeout>;
        const finish = () => {
          settled = true;
          clearTimeout(timer);
          resetTimeout = () => {};
          cancelPending = () => {};
        };
        cancelPending = () => {
          if (settled) return;
          finish();
          reject(new DOMException('Upload cancelled.', 'AbortError'));
        };
        resetTimeout = () => {
          if (settled) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            finish();
            void abort().catch(() => {});
            reject(new Error('Upload connection timed out.'));
          }, idleMs);
        };
        resetTimeout();
        Promise.resolve().then(() => send(body)).then(
          response => { if (!settled) { finish(); resolve(response); } },
          error => { if (!settled) { finish(); reject(error); } },
        );
      });
      return request;
    },
  };
}
