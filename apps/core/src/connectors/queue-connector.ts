import type { InferJobData } from '@next/queues/client';
import type { JobsOptions } from 'bullmq';

import type { JobRegistry } from '@/jobs/registry.js';
import type { AppContext } from '@/utils/context.js';
import { jobManager } from '@/utils/job-manager.js';

type JobName = Extract<keyof JobRegistry, string>;

export class QueueConnector {
  private readonly context: AppContext;
  private readonly manager;

  constructor(context: AppContext) {
    this.context = context;
    this.manager = jobManager.get();
  }

  async dispatch<TName extends JobName>(
    name: TName,
    data: InferJobData<JobRegistry[TName]>,
    options?: JobsOptions
  ) {
    return await this.manager.dispatch(name, this.withTrace(data), options);
  }

  private withTrace<TData>(data: TData) {
    return { ...data, globalTraceId: this.context.globalTraceId };
  }
}
