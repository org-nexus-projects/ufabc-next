import { JobManager } from '@next/queues/manager';
import type { FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { jobRegistry, type JobRegistry } from '@/jobs/registry.js';
import type { OptionalPluginJobs } from '@/plugins/optional.js';

declare module 'fastify' {
  export interface FastifyInstance {
    manager: JobManager<JobRegistry>;
  }
}

export default fp(
  async (
    app: FastifyInstance,
    opts: { redisURL: URL; pluginJobs: Partial<OptionalPluginJobs> }
  ) => {
    const manager = new JobManager<JobRegistry>(
      app,
      { ...jobRegistry, ...opts.pluginJobs },
      opts.redisURL,
      '/v2/board/ui'
    );

    app.decorate('manager', manager);

    app.addHook('onClose', async () => {
      await manager.stop();
    });
    app.log.info('[QUEUE-V2] JobManager available at app.manager');
  },
  { name: 'queue-v2' }
);
