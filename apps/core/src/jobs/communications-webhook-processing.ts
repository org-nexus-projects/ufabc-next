import { defineJob } from '@next/queues/client';
import { UnrecoverableError } from 'bullmq';

import { COMMUNICATIONS_WEBHOOK_EVENTS, JOB_NAMES } from '@/constants.js';
import { communicationsWebhookJobSchema } from '@/schemas/v2/webhook/communications.js';
import { CampaignLeadsService } from '@/services/campaign-leads-service.js';

const retryDelay = 30_000;

export const communicationsWebhookProcessingJob = defineJob(
  JOB_NAMES.COMMUNICATIONS_WEBHOOK_PROCESSING
)
  .input(communicationsWebhookJobSchema)
  .retry(5, retryDelay, { delay: retryDelay, type: 'exponential' })
  .handler(async ({ app, job }) => {
    const { data, eventType, eventKey, occurredAt, globalTraceId } = job.data;

    if (
      eventType === COMMUNICATIONS_WEBHOOK_EVENTS.DIRECT_MESSAGE_STATUS_CHANGE
    ) {
      const service = new CampaignLeadsService(app, { globalTraceId });
      await service.applyDirectMessageStatusChange(data, new Date(occurredAt));
      return { success: true, eventType, eventKey };
    }

    throw new UnrecoverableError('Unsupported Communications webhook event');
  });
