import { handleCallback } from "@vercel/queue";

export const POST = handleCallback(async (message: { jobId?: string; dispatchToken?: string }) => {
  if (!message?.jobId || typeof message.jobId !== "string" || !message.dispatchToken || typeof message.dispatchToken !== "string") {
    throw new Error("invalid_queue_message");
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
    signal: AbortSignal.timeout(280000),
  });

  if (!response.ok) {
    throw new Error("processing_worker_failed");
  }
}, {
  visibilityTimeoutSeconds: 1200,
  retry: () => ({ afterSeconds: 30 }),
});

export const dynamic = "force-dynamic";
