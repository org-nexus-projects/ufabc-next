import { defineJob } from '@next/queues/client';
import { z } from 'zod';

import { JOB_NAMES } from '@/constants.js';
import {
  StudentFailedEventSchema,
  StudentSyncedEventSchema,
} from '@/schemas/ufabc-parser-webhook.js';
import { StudentsService } from '@/services/students-service.js';
import { AppContext } from '@/utils/context.js';

const studentSyncedDataSchema = StudentSyncedEventSchema.shape.data;
const studentFailedDataSchema = StudentFailedEventSchema.shape.data;

export const studentSyncProcessingJob = defineJob(
  JOB_NAMES.STUDENT_SYNC_PROCESSING
)
  .input(
    z.object({
      data: z.union([studentSyncedDataSchema, studentFailedDataSchema]),
      deliveryId: z.string().uuid().describe('Unique webhook delivery ID'),
      event: z
        .enum(['student.synced', 'student.failed'])
        .describe('Event type'),
      timestamp: z.string().describe('Event timestamp'),
    })
  )
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new StudentsService(context);
    const { data, deliveryId, event } = job.data;

    return await service.processStudentSyncEvent({ data, deliveryId, event });
  });
