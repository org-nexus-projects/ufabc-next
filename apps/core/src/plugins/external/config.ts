import type { FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { Config } from '@/config.js';

export default fp(
  async (app: FastifyInstance) => {
    app.decorate('config', Config);
  },
  { name: 'config' }
);
