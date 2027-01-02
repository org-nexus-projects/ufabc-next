import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES } from '@/constants.js';
import { CmccPlansService } from '@/services/cmcc-plans-service.js';
import { AppContext } from '@/utils/context.js';
import { isCmccPlanUrl } from '@/utils/download-url.js';

export const cmccPlansScheduleJob = defineJob(JOB_NAMES.CMCC_PLANS_SCHEDULE)
  .input(z.object({}))
  .every('1 day')
  .handler(async ({ globalTraceId }) => {
    const context = new AppContext(globalTraceId);
    const service = new CmccPlansService(context);

    return await service.dispatchPlansToProcess();
  });

export const cmccPlanJob = defineJob(JOB_NAMES.CMCC_PLAN)
  .input(
    z.object({
      componentId: z.string(),
      url: z.string().refine(isCmccPlanUrl),
    })
  )
  .concurrency(3)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new CmccPlansService(context);

    return await service.processPlan(job.data);
  });
