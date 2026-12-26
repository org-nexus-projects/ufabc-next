import type { JobManager } from '@next/queues/manager';

import type { JobRegistry } from '@/jobs/registry.js';
import { ProcessSingleton } from '@/utils/process-singleton.js';

export const jobManager = new ProcessSingleton<JobManager<JobRegistry>>(
  'job-manager'
);
