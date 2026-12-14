import {handleCallback} from '@vercel/queue';

export const POST: (request: Request) => Promise<Response> = handleCallback(
  async (message: {jobId?: string; dispatchToken?: string}) => {
    const startedAt = Date.now();
    if (typeof message?.jobId !== 'string' || !message.jobId ||
        typeof message.dispatchToken !== 'string' || !message.dispatchToken) {
      throw new Error('invalid_queue_message');
    }
    const {runCloudflarePdfJob} = await import('@/lib/processing/statement-job');
    const reader=await import('@/lib/processing/native-import');
    const result=await runCloudflarePdfJob({jobId:message.jobId,dispatchToken:message.dispatchToken,startedAt},reader,false);
    // A checkpoint handoff already advanced the job: pick it up again quickly.
    // Only a true deferral (lease held elsewhere / not due) waits the longer interval.
    if (result === 'continued') throw new Error('processing_continued');
    if (result === 'deferred') throw new Error('processing_deferred');
  },
  {visibilityTimeoutSeconds:300,retry:(error)=>({afterSeconds:error instanceof Error&&error.message==='processing_continued'?5:30})},
);

export const dynamic = 'force-dynamic';
