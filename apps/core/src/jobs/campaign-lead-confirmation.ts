import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES } from '@/constants.js';
import { CampaignLeadsService } from '@/services/campaign-leads-service.js';

const retryDelay = 30_000;

export const requestCampaignLeadConfirmationJob = defineJob(
  JOB_NAMES.REQUEST_CAMPAIGN_LEAD_CONFIRMATION
)
  .input(
    z.object({
      globalTraceId: z.string(),
      leadId: z.string().regex(/^[a-f0-9]{24}$/u),
    })
  )
  .retry(5, retryDelay, { delay: retryDelay, type: 'exponential' })
  .handler(async ({ app, job }) => {
    const { globalTraceId, leadId } = job.data;
    const service = new CampaignLeadsService(app, { globalTraceId });
    await service.requestConfirmation(
      leadId,
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
    );
  });

export const campaignLeadConfirmationRecoveryJob = defineJob(
  JOB_NAMES.CAMPAIGN_LEAD_CONFIRMATION_RECOVERY
)
  .every('1 minute')
  .concurrency(1)
  .handler(async ({ app }) => {
    await new CampaignLeadsService(app).recoverPendingConfirmations();
  });
