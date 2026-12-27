import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { ComponentEnrollmentsUpdatedEventSchema } from '@/schemas/v2/webhook/ufabc-parser.js';
import { ComponentEnrollmentsService } from '@/services/component-enrollments-service.js';
import { AppContext } from '@/utils/context.js';

export const updateComponentEnrollmentsJob = defineJob(
  JOB_NAMES.UPDATE_COMPONENT_ENROLLMENTS
)
  .input(ComponentEnrollmentsUpdatedEventSchema.shape.data)
  // the component may still be in the queue of component.created
  .retry(5, 60_000, { delay: 60_000, type: 'exponential' })
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new ComponentEnrollmentsService(context);

    return await service.updateFromParser(job.data);
  });
