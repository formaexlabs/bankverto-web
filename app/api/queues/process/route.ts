import {handleCallback} from '@vercel/queue';

export const POST: (request: Request) => Promise<Response> = handleCallback(
  async (message: {jobId?: string; dispatchToken?: string}) => {
    if (typeof message?.jobId !== 'string' || !message.jobId ||
        typeof message.dispatchToken !== 'string' || !message.dispatchToken) {
      throw new Error('invalid_queue_message');
    }
    const {runCloudflarePdfJob} = await import('@/lib/processing/statement-job');
    const result=await runCloudflarePdfJob({jobId:message.jobId,dispatchToken:message.dispatchToken},undefined,false);
    if (result === 'deferred') throw new Error('processing_deferred');
  },
  {visibilityTimeoutSeconds:300,retry:()=>({afterSeconds:30})},
);

export const dynamic = 'force-dynamic';
