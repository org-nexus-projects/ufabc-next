import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { ComponentFileStatusChangeSchema } from '@/schemas/ufabc-parser-webhook.js';
import { ComponentArchivesService } from '@/services/component-archives-service.js';
import { AppContext } from '@/utils/context.js';

export const componentFileProcessingJob = defineJob(
  JOB_NAMES.COMPONENT_FILE_PROCESSING
)
  .input(ComponentFileStatusChangeSchema)
  .concurrency(3)
  .retry(5, 60_000, { delay: 60_000, type: 'exponential' })
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const componentArchivesService = new ComponentArchivesService(context);

    return await componentArchivesService.applyStatusChange(job.data);
  });
