import type { FastifyInstance } from 'fastify';
import { JobManager } from '@next/queues/manager';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { jobRegistry } from '@/jobs/registry.js';
import { jobManager } from '@/utils/job-manager.js';

export default fp(
  async (app: FastifyInstance, opts: { redisURL: URL }) => {
    const manager = new JobManager(
      app,
      jobRegistry,
      opts.redisURL,
      '/v2/board/ui'
    );

    jobManager.register(manager);

    app.addHook('onClose', async () => {
      await manager.stop();
    });
  },
  { name: 'queue-v2' }
);
