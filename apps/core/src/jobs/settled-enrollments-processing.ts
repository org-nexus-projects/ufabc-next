import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { ClassSettledEventSchema } from '@/schemas/v2/webhook/ufabc-parser.js';
import { EnrollmentsService } from '@/services/enrollments-service.js';
import { AppContext } from '@/utils/context.js';

export const settledEnrollmentsProcessingJob = defineJob(
  JOB_NAMES.PROCESS_SETTLED_ENROLLMENTS
)
  .input(ClassSettledEventSchema)
  .handler(async ({ globalTraceId, job }) => {
    const { classes, ra, season } = job.data.data;
    const context = new AppContext(globalTraceId);
    const service = new EnrollmentsService(context);

    return await service.syncSettledClasses({
      classes,
      ra: Number(ra),
      season,
    });
  });
