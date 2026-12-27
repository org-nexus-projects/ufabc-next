import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { Config } from '@/config.js';

export default fp(
  async (app: FastifyInstance, options: FastifyPluginOptions) => {
    app.decorate('config', { ...Config, ...options.config });
  },
  { name: 'config' }
);
