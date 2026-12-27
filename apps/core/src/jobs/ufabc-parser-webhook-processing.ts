import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { UfabcParserWebhookSchema } from '@/schemas/v2/webhook/ufabc-parser.js';
import { WebhookService } from '@/services/webhook-service.js';
import { AppContext } from '@/utils/context.js';

export const ufabcParserWebhookProcessingJob = defineJob(
  JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING
)
  .input(UfabcParserWebhookSchema)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const webhookService = new WebhookService(context);

    return await webhookService.routeEvent(job.data);
  });
