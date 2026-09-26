import { handleCallback } from "@vercel/queue";

export const POST = handleCallback(async (message: { jobId?: string }) => {
  if (!message?.jobId || typeof message.jobId !== "string") {
    throw new Error("invalid_queue_message");
  }

  const processingUrl = process.env.PROCESSING_API_URL || "https://bankverto-processing.vercel.app";
  const queueSecret = process.env.QUEUE_CONSUMER_SECRET || process.env.PROCESSING_SHARED_SECRET;
  if (!queueSecret) throw new Error("processing_queue_not_configured");

  const response = await fetch(`${processingUrl.endsWith("/") ? processingUrl.slice(0, -1) : processingUrl}/v1/internal/worker`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${queueSecret}`,
    },
    body: JSON.stringify({ job_id: message.jobId }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("processing_worker_failed");
  }
}, {
  visibilityTimeoutSeconds: 1200,
  retry: () => ({ afterSeconds: 30 }),
});

export const dynamic = "force-dynamic";
