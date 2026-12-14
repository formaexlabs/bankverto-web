import {handleCallback} from '@vercel/queue';

export const POST: (request: Request) => Promise<Response> = handleCallback(
  async (message: {jobId?: string; dispatchToken?: string}) => {
    const startedAt = Date.now();
    if (typeof message?.jobId !== 'string' || !message.jobId ||
        typeof message.dispatchToken !== 'string' || !message.dispatchToken) {
      throw new Error('invalid_queue_message');
    }
    const {runCloudflarePdfJob} = await import('@/lib/processing/statement-job');
    const result=await runCloudflarePdfJob({jobId:message.jobId,dispatchToken:message.dispatchToken,startedAt},undefined,false);
    // A checkpoint handoff already advanced the job: pick it up again quickly.
    // Only a true deferral (lease held elsewhere / not due) waits the longer interval.
    if (result === 'continued') {
      try {
        const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
        const rawVercelUrl = process.env.VERCEL_URL?.trim();
        const baseUrl = rawSiteUrl
          ? rawSiteUrl.replace(/\/+$/, '')
          : rawVercelUrl
            ? `https://${rawVercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
            : '';
        const cronSecret = process.env.CRON_SECRET?.trim() || '';
        if (baseUrl && cronSecret) {
          const { createServiceAdmin } = await import('@/lib/supabase/service-admin');
          const admin = createServiceAdmin(AbortSignal.timeout(5000));
          await admin.rpc('trigger_processing_worker', {
            p_url: `${baseUrl}/api/queues/process-priority`,
            p_secret: cronSecret,
            p_payload: { jobId: message.jobId, dispatchToken: message.dispatchToken },
          });
        }
      } catch {
        // Non-fatal: queue retry continues below.
      }
      throw new Error('processing_continued');
    }
    if (result === 'deferred') throw new Error('processing_deferred');
  },
  {visibilityTimeoutSeconds:300,retry:(error)=>({afterSeconds:error instanceof Error&&error.message==='processing_continued'?5:30})},
);

export const dynamic = 'force-dynamic';
