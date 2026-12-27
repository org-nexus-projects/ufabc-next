import { defineJob } from '@next/queues/client';
import z from 'zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import { SummaryGenerationService } from '@/services/summary-generation-service.js';
import { AppContext } from '@/utils/context.js';

export const teacherCommentCreatedJob = defineJob(
  JOB_NAMES.TEACHER_COMMENT_CREATED
)
  .input(z.object({ teacherId: z.string() }))
  .concurrency(5)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const queueConnector = new QueueConnector(context);
    const { teacherId } = job.data;
    const service = new SummaryGenerationService(context);

    const shouldSummarize = await service.hasEnoughNewComments(teacherId);
    if (!shouldSummarize) {
      return { dispatched: false, teacherId };
    }

    await queueConnector.dispatch(JOB_NAMES.TEACHER_SUMMARY, { teacherId });
    return { dispatched: true, teacherId };
  });

export const teacherSummaryJob = defineJob(JOB_NAMES.TEACHER_SUMMARY)
  .input(z.object({ teacherId: z.string() }))
  .concurrency(1)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new SummaryGenerationService(context);

    return await service.generateSummary(job.data.teacherId);
  });
