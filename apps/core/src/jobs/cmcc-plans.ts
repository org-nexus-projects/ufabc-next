import { defineJob } from '@next/queues/client';
import z from 'zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import { CmccPlansService } from '@/services/cmcc-plans-service.js';
import { AppContext } from '@/utils/context.js';
import { isCmccPlanUrl } from '@/utils/download-url.js';

export const cmccPlansScheduleJob = defineJob(JOB_NAMES.CMCC_PLANS_SCHEDULE)
  .input(z.object({}))
  .every('1 day')
  .handler(async ({ globalTraceId }) => {
    const context = new AppContext(globalTraceId);
    const queueConnector = new QueueConnector(context);
    const service = new CmccPlansService(context);
    const targets = await service.findPlansToProcess();

    for (const target of targets) {
      await queueConnector.dispatch(JOB_NAMES.CMCC_PLAN, target);
    }

    return { dispatched: targets.length };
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
    const queueConnector = new QueueConnector(context);
    const { componentId, url } = job.data;

    const service = new CmccPlansService(context);
    const result = await service.processPlan({ componentId, url });

    if (result.changed) {
      await queueConnector.dispatch(JOB_NAMES.ARCHIVE_EXTRACTION, {
        archiveId: result.archiveId.toString(),
      });
    }

    return result;
  });
