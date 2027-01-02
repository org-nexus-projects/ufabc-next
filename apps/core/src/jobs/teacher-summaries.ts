import { defineJob } from '@next/queues/client';
import z from 'zod';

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
    const service = new SummaryGenerationService(context);

    return await service.requestSummaryIfReady(job.data.teacherId);
  });

export const teacherSummaryJob = defineJob(JOB_NAMES.TEACHER_SUMMARY)
  .input(z.object({ teacherId: z.string() }))
  .concurrency(1)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new SummaryGenerationService(context);

    return await service.generateSummary(job.data.teacherId);
  });
