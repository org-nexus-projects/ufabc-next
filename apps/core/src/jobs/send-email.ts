import { defineJob } from '@next/queues/client';

import { JOB_NAMES } from '@/constants.js';
import { accountEmailSchema } from '@/schemas/account-email.js';
import { EmailService } from '@/services/email-service.js';
import { AppContext } from '@/utils/context.js';

export const sendEmailJob = defineJob(JOB_NAMES.SEND_EMAIL)
  .input(accountEmailSchema)
  .handler(async ({ globalTraceId, job }) => {
    const context = new AppContext(globalTraceId);
    const service = new EmailService(context);

    await service.sendAccountEmail(job.data);
  });
