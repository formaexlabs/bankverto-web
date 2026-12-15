import {handleCallback, send} from '@vercel/queue';

// A continuation is published as a NEW message instead of letting this one be
// redelivered. Redelivery would count against the trigger's maxDeliveries (100)
// and the message's 24 h retention, which a 1,000-page statement can exceed;
// a fresh message restarts both budgets and is deduplicated by idempotencyKey.
const TOPIC = 'bankverto-ocr-standalone-priority';

export const POST: (request: Request) => Promise<Response> = handleCallback(
  async (message: {jobId?: string; dispatchToken?: string}, metadata?: {messageId?: string}) => {
    const startedAt = Date.now();
    if (typeof message?.jobId !== 'string' || !message.jobId ||
        typeof message.dispatchToken !== 'string' || !message.dispatchToken) {
      throw new Error('invalid_queue_message');
    }
    const {runCloudflarePdfJob} = await import('@/lib/processing/statement-job');
    const result=await runCloudflarePdfJob({jobId:message.jobId,dispatchToken:message.dispatchToken,startedAt},undefined,true);
    if (result !== 'continued' && result !== 'deferred') return;
    // 'continued': a checkpoint handoff already advanced the job, pick it up again quickly.
    // 'deferred': lease held elsewhere / processing slot busy, wait the longer interval.
    if (!metadata?.messageId) throw new Error(result === 'continued' ? 'processing_continued' : 'processing_deferred');
    await send(TOPIC, {jobId: message.jobId, dispatchToken: message.dispatchToken}, {
      idempotencyKey: `ocr-next:${metadata.messageId}`,
      delaySeconds: result === 'continued' ? 2 : 30,
    });
  },
  {visibilityTimeoutSeconds:300,retry:(error)=>({afterSeconds:error instanceof Error&&error.message==='processing_continued'?5:30})},
);

export const dynamic = 'force-dynamic';
