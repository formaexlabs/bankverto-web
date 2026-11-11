import { handleCallback } from "@vercel/queue";

class DeferredProcessing extends Error {
  readonly afterSeconds:number;
  constructor(afterSeconds:unknown){
    super('processing_provider_backoff');
    const delay=Number(afterSeconds);
    this.afterSeconds=Number.isFinite(delay)?Math.max(1,Math.min(900,Math.ceil(delay))):30;
  }
}

export const POST: (request:Request)=>Promise<Response> = handleCallback(async (message: { jobId?: string; dispatchToken?: string }) => {
  if (!message?.jobId || typeof message.jobId !== "string" || !message.dispatchToken || typeof message.dispatchToken !== "string") {
    throw new Error("invalid_queue_message");
  }

  const deadline = AbortSignal.timeout(280000);
  if (process.env.BANKVERTO_MODAL_OCR_ENABLED === "true") {
    const { serviceBridgeConfiguration } = await import("@/lib/billing-readiness");
    const bridge = serviceBridgeConfiguration();
    if (!bridge?.headers["Modal-Key"]) throw new Error("modal_worker_not_configured");
    try {
      const attempt = await fetch(bridge.base + "/v1/internal/modal-worker", {
        method: "POST",
        headers: { ...bridge.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ job_id: message.jobId, dispatch_token: message.dispatchToken }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([deadline, AbortSignal.timeout(140000)]),
      });
      if (attempt.ok && (await attempt.json()).status === "completed") return;
    } catch {
      // The legacy consumer validates the token and claims the same job.
      // A held Modal lease prevents a second worker from writing results.
    }
  }

  const processingUrl = process.env.PROCESSING_API_URL || "https://bankverto-processing.vercel.app";
  const queueSecret = process.env.QUEUE_CONSUMER_SECRET || process.env.PROCESSING_SHARED_SECRET;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (queueSecret) headers.Authorization = `Bearer ${queueSecret}`;

  const response = await fetch(`${processingUrl.endsWith("/") ? processingUrl.slice(0, -1) : processingUrl}/v1/internal/worker`, {
    method: "POST",
    headers,
    body: JSON.stringify({ job_id: message.jobId, dispatch_token: message.dispatchToken }),
    cache: "no-store",
    signal: deadline,
  });

  if (!response.ok) {
    throw new Error("processing_worker_failed");
  }
  const result = await response.json();
  if (result.status === "deferred") throw new DeferredProcessing(result.retry_after_seconds);
  if (result.status === "continuing" || result.status === "idle") throw new Error("processing_continue");
  if (!["completed", "already_completed", "terminal", "partial", "awaiting_input", "paused"].includes(result.status)) {
    throw new Error("invalid_worker_response");
  }
}, {
  visibilityTimeoutSeconds: 360,
  retry: (error) => ({ afterSeconds: error instanceof DeferredProcessing ? error.afterSeconds : error instanceof Error && error.message === "processing_continue" ? 1 : 30 }),
});

export const dynamic = "force-dynamic";
