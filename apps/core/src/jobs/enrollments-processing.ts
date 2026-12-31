import { defineJob } from '@next/queues/client';
import { z } from 'zod';

import { JOB_NAMES } from '@/constants.js';
import { StudentSyncedEventSchema } from '@/schemas/v2/webhook/ufabc-parser.js';
import { EnrollmentsService } from '@/services/enrollments-service.js';
import { AppContext } from '@/utils/context.js';

export const enrollmentsProcessingJob = defineJob(
  JOB_NAMES.PROCESS_COMPONENTS_ENROLLMENTS
)
  .input(
    z.object({
      coefficientsBySeason: z
        .record(
          z.string(),
          z.object({
            ca: z.number(),
            cp: z.number().nullable(),
            cr: z.number(),
          })
        )
        .optional()
        .describe('Coefficients the student had when each season started'),
      component: StudentSyncedEventSchema.shape.data.shape.components,
      historyJobId: z
        .string()
        .optional()
        .describe(
          'History processing job ID to update with enrollment references'
        ),
      ra: z.number(),
    })
  )
  .iterator('component')
  .concurrency(5)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new EnrollmentsService(context);

    const enrollmentId = await service.syncHistoryComponent(job.data);

    return { enrollmentId };
  });
