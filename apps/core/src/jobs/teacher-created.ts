import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES, PARSER_WEBHOOK_SUPPORTED_EVENTS } from '@/constants.js';
import { TeacherCreatedEventSchema } from '@/schemas/ufabc-parser-webhook.js';
import { TeachersService } from '@/services/teachers-service.js';
import { AppContext } from '@/utils/context.js';

export const teacherCreatedJob = defineJob(JOB_NAMES.TEACHER_CREATED)
  .input(
    z.object({
      data: TeacherCreatedEventSchema.shape.data,
      deliveryId: z.uuid().describe('Unique webhook delivery ID'),
      event: z.enum(PARSER_WEBHOOK_SUPPORTED_EVENTS),
      timestamp: z.string().describe('Event timestamp'),
    })
  )
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new TeachersService(context);
    const { name, siape, teacherKey } = job.data.data;

    return await service.handleTeacherCreated({
      name,
      siape,
      teacherKey,
    });
  });
