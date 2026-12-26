import { defineJob } from '@next/queues/client';
import z from 'zod';

import { JOB_NAMES } from '@/constants.js';
import { CmccPlansService } from '@/services/cmcc-plans-service.js';
import { AppContext } from '@/utils/context.js';

export const cmccPlansScheduleJob = defineJob(JOB_NAMES.CMCC_PLANS_SCHEDULE)
  .input(z.object({}))
  .every('1 day')
  .handler(async ({ app, globalTraceId }) => {
    const context = new AppContext(globalTraceId);
    const service = new CmccPlansService(context);
    const targets = await service.findPlansToProcess();

    for (const target of targets) {
      await app.manager.dispatch(JOB_NAMES.CMCC_PLAN, target);
    }

    return { dispatched: targets.length };
  });

export const cmccPlanJob = defineJob(JOB_NAMES.CMCC_PLAN)
  .input(
    z.object({
      componentId: z.string(),
      globalTraceId: z.string().optional(),
      url: z.string().url(),
    })
  )
  .concurrency(3)
  .handler(async ({ app, globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const { componentId, url } = job.data;

    const service = new CmccPlansService(context);
    const result = await service.processPlan({ componentId, url });

    if (result.changed) {
      await app.manager.dispatch(JOB_NAMES.ARCHIVE_EXTRACTION, {
        archiveId: result.archiveId.toString(),
        globalTraceId,
      });
    }

    return result;
  });
