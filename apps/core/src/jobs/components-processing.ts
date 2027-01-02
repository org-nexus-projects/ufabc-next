import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES, PARSER_WEBHOOK_SUPPORTED_EVENTS } from '@/constants.js';
import { ComponentSateSchema } from '@/schemas/ufabc-parser-webhook.js';
import { ComponentsService } from '@/services/components-service.js';
import { AppContext } from '@/utils/context.js';

export const createComponentJob = defineJob(JOB_NAMES.COMPONENTS_PROCESSING)
  .input(
    z.object({
      data: ComponentSateSchema.shape.data,
      deliveryId: z.string().uuid().describe('Unique webhook delivery ID'),
      event: z.enum(PARSER_WEBHOOK_SUPPORTED_EVENTS),
      timestamp: z.string().describe('Event timestamp'),
    })
  )
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new ComponentsService(context);

    return await service.syncFromParser(job.data.data.componentKey);
  });
