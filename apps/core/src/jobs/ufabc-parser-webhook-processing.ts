import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { ufabcParserWebhookJobSchema } from '@/schemas/ufabc-parser-webhook.js';
import { ParserWebhookService } from '@/services/parser-webhook-service.js';
import { AppContext } from '@/utils/context.js';

export const ufabcParserWebhookProcessingJob = defineJob(
  JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING
)
  .input(ufabcParserWebhookJobSchema)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new ParserWebhookService(context);

    return await service.routeWebhook(job.data);
  });
