import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { helpFormSchema } from '@/schemas/help.js';
import { HelpService } from '@/services/help-service.js';
import { AppContext } from '@/utils/context.js';

export const helpRequestJob = defineJob(JOB_NAMES.HELP_REQUEST)
  .input(helpFormSchema)
  .concurrency(5)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new HelpService(context);
    const pageId = await service.registerRequest(
      job.data,
      new Date(job.timestamp)
    );

    return { pageId };
  });
