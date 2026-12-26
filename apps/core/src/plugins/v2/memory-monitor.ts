import type { FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { SystemService } from '@/services/system-service.js';
import { AppContext } from '@/utils/context.js';

declare module 'fastify' {
  export interface FastifyInstance {
    systemService: SystemService;
  }
}

export default fp(
  async (app: FastifyInstance) => {
    const systemService = new SystemService(new AppContext(), {
      mongoose: app.mongoose,
      redis: app.redis,
    });

    app.decorate('systemService', systemService);

    systemService.startMemoryMonitor();

    app.addHook('onClose', () => {
      systemService.stopMemoryMonitor();
    });

    app.log.info(
      '[MEMORY-MONITOR] SystemService available at app.systemService'
    );
  },
  {
    name: 'memory-monitor',
    dependencies: ['mongoose-connector', 'redis'],
  }
);
